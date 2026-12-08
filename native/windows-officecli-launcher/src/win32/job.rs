use std::mem::{size_of, zeroed};
use std::ptr::{null, null_mut};
use windows_sys::Win32::Foundation::{CloseHandle, FALSE, HANDLE, INVALID_HANDLE_VALUE};
use windows_sys::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, JobObjectAssociateCompletionPortInformation,
    JobObjectExtendedLimitInformation, SetInformationJobObject, TerminateJobObject,
    JOBOBJECT_ASSOCIATE_COMPLETION_PORT, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
    JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
};
use windows_sys::Win32::System::SystemInformation::GetTickCount64;
use windows_sys::Win32::System::SystemServices::JOB_OBJECT_MSG_ACTIVE_PROCESS_ZERO;
use windows_sys::Win32::System::IO::{
    CreateIoCompletionPort, GetQueuedCompletionStatus, OVERLAPPED,
};

pub struct ContainmentJob {
    job: HANDLE,
    completion_port: HANDLE,
}

impl ContainmentJob {
    pub fn new() -> Option<Self> {
        let mut me = Self {
            job: null_mut(),
            completion_port: null_mut(),
        };
        me.job = unsafe { CreateJobObjectW(null(), null()) };
        me.completion_port =
            unsafe { CreateIoCompletionPort(INVALID_HANDLE_VALUE, null_mut(), 0, 1) };
        if me.job.is_null() || me.completion_port.is_null() {
            return None;
        }

        let mut limits: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = unsafe { zeroed() };
        limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        let limits_ok = unsafe {
            SetInformationJobObject(
                me.job,
                JobObjectExtendedLimitInformation,
                (&raw const limits).cast(),
                size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            )
        };
        if limits_ok == FALSE {
            return None;
        }

        let association = JOBOBJECT_ASSOCIATE_COMPLETION_PORT {
            CompletionKey: me.job,
            CompletionPort: me.completion_port,
        };
        let assoc_ok = unsafe {
            SetInformationJobObject(
                me.job,
                JobObjectAssociateCompletionPortInformation,
                (&raw const association).cast(),
                size_of::<JOBOBJECT_ASSOCIATE_COMPLETION_PORT>() as u32,
            )
        };
        if assoc_ok == FALSE {
            return None;
        }

        Some(me)
    }

    /// # Safety
    /// `process` must be a valid Win32 process handle.
    pub unsafe fn assign(&self, process: HANDLE) -> bool {
        unsafe { AssignProcessToJobObject(self.job, process) != FALSE }
    }

    pub fn wait_for_drain(&self, timeout_ms: u32) -> bool {
        let deadline = unsafe { GetTickCount64() }.saturating_add(u64::from(timeout_ms));
        loop {
            let now = unsafe { GetTickCount64() };
            let remaining = deadline.saturating_sub(now).min(u64::from(u32::MAX)) as u32;
            let mut message: u32 = 0;
            let mut completion_key: usize = 0;
            let mut overlapped: *mut OVERLAPPED = null_mut();
            let ok = unsafe {
                GetQueuedCompletionStatus(
                    self.completion_port,
                    &mut message,
                    &mut completion_key,
                    &mut overlapped,
                    remaining,
                )
            };
            if ok == FALSE {
                return false;
            }
            if message == JOB_OBJECT_MSG_ACTIVE_PROCESS_ZERO {
                return true;
            }
            if unsafe { GetTickCount64() } >= deadline {
                return false;
            }
        }
    }

    pub fn stop(&self, exit_code: u32) {
        if !self.job.is_null() {
            unsafe {
                TerminateJobObject(self.job, exit_code);
            }
        }
    }
}

impl Drop for ContainmentJob {
    fn drop(&mut self) {
        unsafe {
            if !self.job.is_null() {
                CloseHandle(self.job);
            }
            if !self.completion_port.is_null() {
                CloseHandle(self.completion_port);
            }
        }
    }
}
