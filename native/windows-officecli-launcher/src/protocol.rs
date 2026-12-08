use crate::sha256::sha256_file;
use crate::LAUNCHER_VERSION;
use serde::Deserialize;
use serde_json::json;
use std::fs::{self, File};
use std::io::Read;
use std::path::Path;

pub const MAX_REQUEST_BYTES: u64 = 64 * 1024;
pub const RECEIPT_KIND: &str = "officecli-containment-receipt-v1";

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchRequest {
    pub binary_version: String,
    pub execution_copy: String,
    pub input_path: String,
    pub workspace_path: String,
    pub policy_digest: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LaunchResult {
    pub exit_code: u32,
    pub reason: String,
}

#[derive(Deserialize)]
struct RawRequest {
    operation: String,
    #[serde(flatten)]
    request: LaunchRequest,
}

pub fn parse_bounded_request(path: &Path) -> Result<LaunchRequest, String> {
    let file = File::open(path).map_err(|e| e.to_string())?;
    let len = file.metadata().map_err(|e| e.to_string())?.len();
    if len == 0 || len > MAX_REQUEST_BYTES {
        return Err("request size out of bounds".into());
    }
    let mut bytes = Vec::new();
    file.take(MAX_REQUEST_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| e.to_string())?;
    if bytes.is_empty() || bytes.len() as u64 > MAX_REQUEST_BYTES {
        return Err("request bytes out of bounds".into());
    }
    let text = String::from_utf8(bytes).map_err(|e| e.to_string())?;
    let raw: RawRequest = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    if raw.operation != "validate" {
        return Err("unsupported operation".into());
    }
    let r = &raw.request;
    let invalid = |s: &str| s.is_empty() || s.bytes().any(|b| b < 0x20);
    if [
        &r.binary_version,
        &r.execution_copy,
        &r.input_path,
        &r.workspace_path,
        &r.policy_digest,
    ]
    .into_iter()
    .any(|s| invalid(s))
    {
        return Err("invalid request field".into());
    }
    Ok(raw.request)
}

pub fn build_receipt(
    request: &LaunchRequest,
    result: &LaunchResult,
    launcher_path: &Path,
) -> Result<String, String> {
    let exec_path = Path::new(&request.execution_copy);
    let executable_hash = sha256_file(exec_path).map_err(|e| e.to_string())?;
    let input_hash = sha256_file(Path::new(&request.input_path)).map_err(|e| e.to_string())?;
    let launcher_hash = sha256_file(launcher_path).map_err(|e| e.to_string())?;
    let byte_length = fs::metadata(exec_path).map_err(|e| e.to_string())?.len();
    let verdict = if result.exit_code == 0 {
        "qualified"
    } else {
        "failed"
    };
    let receipt = json!({
        "kind": RECEIPT_KIND,
        "verdict": verdict,
        "operation": "validate",
        "executionCopy": { "canonicalPath": request.execution_copy, "sha256": executable_hash, "byteLength": byte_length },
        "launcher": { "sha256": launcher_hash, "version": LAUNCHER_VERSION },
        "binary": { "sha256": executable_hash, "version": request.binary_version },
        "inputSha256": input_hash,
        "policyDigest": request.policy_digest,
        "exitCode": result.exit_code,
        "reason": result.reason,
    });
    serde_json::to_string(&receipt).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;
    use std::path::PathBuf;

    fn tmp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("oc-proto-{tag}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }
    fn put(dir: &Path, name: &str, data: &[u8]) -> PathBuf {
        let p = dir.join(name);
        fs::write(&p, data).unwrap();
        p
    }

    #[test]
    fn parses_valid_request_and_rejects_invalid_inputs() {
        let dir = tmp_dir("parse");
        let ok = br#"{"operation":"validate","binaryVersion":"1.0.135","executionCopy":"C:\\a\\b.exe","inputPath":"C:\\w\\in.pptx","workspacePath":"C:\\w","policyDigest":"abc123"}"#;
        let req = parse_bounded_request(&put(&dir, "ok.json", ok)).unwrap();
        assert_eq!(req.binary_version, "1.0.135");
        assert_eq!(req.policy_digest, "abc123");
        let big = vec![b' '; MAX_REQUEST_BYTES as usize + 1];
        for (n, raw) in [
            ("empty", b"".as_slice()),
            ("big", &big),
            ("utf8", &[0xFF, 0xFE, b'{', b'}']),
            ("op", br#"{"operation":"convert","binaryVersion":"1","executionCopy":"a","inputPath":"b","workspacePath":"c","policyDigest":"d"}"#),
            ("miss", br#"{"operation":"validate","binaryVersion":"1"}"#),
            ("blank", br#"{"operation":"validate","binaryVersion":"","executionCopy":"a","inputPath":"b","workspacePath":"c","policyDigest":"d"}"#),
            ("ctrl", br#"{"operation":"validate","binaryVersion":"1","executionCopy":"a\nb","inputPath":"b","workspacePath":"c","policyDigest":"d"}"#),
        ] {
            assert!(parse_bounded_request(&put(&dir, n, raw)).is_err(), "{n}");
        }
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn builds_exact_receipt_schema_with_verdicts_and_uppercase_hashes() {
        let dir = tmp_dir("receipt");
        let exec = put(&dir, "officecli.exe", b"exec-bytes");
        let input = put(&dir, "deck.pptx", b"pptx-bytes");
        let launcher = put(&dir, "launcher.exe", b"launcher");
        let req = LaunchRequest {
            binary_version: "1.0.135".into(),
            execution_copy: exec.to_string_lossy().into(),
            input_path: input.to_string_lossy().into(),
            workspace_path: dir.to_string_lossy().into(),
            policy_digest: "POL1".into(),
        };
        let emit = |code, reason: &str| -> Value {
            let res = LaunchResult {
                exit_code: code,
                reason: reason.into(),
            };
            serde_json::from_str(&build_receipt(&req, &res, &launcher).unwrap()).unwrap()
        };
        let ok = emit(0, "completed");
        assert_eq!(
            ok,
            json!({
                "kind": RECEIPT_KIND, "verdict": "qualified", "operation": "validate",
                "executionCopy": { "canonicalPath": req.execution_copy, "sha256": ok["executionCopy"]["sha256"], "byteLength": 10 },
                "launcher": { "sha256": ok["launcher"]["sha256"], "version": "1.0.0" },
                "binary": { "sha256": ok["executionCopy"]["sha256"], "version": "1.0.135" },
                "inputSha256": ok["inputSha256"], "policyDigest": "POL1", "exitCode": 0, "reason": "completed"
            })
        );
        for k in [
            &ok["executionCopy"]["sha256"],
            &ok["launcher"]["sha256"],
            &ok["inputSha256"],
        ] {
            let s = k.as_str().unwrap();
            assert!(s.len() == 64 && s.bytes().all(|b| matches!(b, b'0'..=b'9' | b'A'..=b'F')));
        }
        let fail = emit(7, "target-failed");
        assert_eq!(fail["verdict"], "failed");
        assert_eq!(fail["exitCode"], 7);
        let _ = fs::remove_dir_all(&dir);
    }
}
