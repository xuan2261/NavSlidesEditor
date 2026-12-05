const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { build } = require('esbuild')
const { publishVendorAssets } = require('./vendor-publication')
const { buildEducationRuntime } = require('./build-education-runtime')
const { buildPptxSemanticOutputRuntime } = require('./build-pptx-semantic-output-runtime')
const { prepareTikzVendor } = require('./tikz-vendor-publication')
const {
  REVEAL_REQUIRED_VENDOR_PATHS,
  REVEAL_RUNTIME_VERSION,
  REVEAL_VENDOR_COPY_SPEC,
} = require('../shared/src/reveal-runtime-assets')

const rootDir = path.join(__dirname, '..')

function getPackagePath(packagePath) {
  const candidates = [
    path.join(rootDir, 'server', 'node_modules', packagePath),
    path.join(rootDir, 'client', 'node_modules', packagePath),
    path.join(rootDir, 'node_modules', packagePath),
  ]
  return candidates.find((candidate) => fs.existsSync(candidate)) || null
}

const localSpecs = [
  [REVEAL_VENDOR_COPY_SPEC.sourceLabel, REVEAL_VENDOR_COPY_SPEC.destination],
  ['katex/dist', 'katex/dist'],
  ['chart.js/dist', 'chart.js/dist'],
  ['highlight.js/styles', 'highlight.js/styles'],
  ['highlight.js/lib', 'highlight.js/lib'],
  ['d3/dist', 'd3/dist'],
  ['socket.io-client/dist', 'socket.io'],
  ['@fortawesome/fontawesome-free/css', 'font-awesome/css'],
  ['@fortawesome/fontawesome-free/webfonts', 'font-awesome/webfonts'],
  ['marked/lib/marked.umd.js', 'marked/marked.min.js'],
]

const chalkboardImages = [
  ['blackboard.png', 'a29572c59cb29034525dfd7962d134984bd05bf1f68375eeea1bc5858b641d05'],
  ['whiteboard.png', '843b8ee837b0600704f810374864c2427bf58eea87f0c69aa20dc5806a2c17d3'],
  ['sponge.png', '5433ff456b5de3de20659d4ffb8d6132ad22198050247240cace95ffae68992b'],
  ['boardmarker-black.png', '44438a0230ec371aa945dcf8819c635472ccf4a91c757bae8b3605aa3756160b'],
  ['boardmarker-blue.png', '27b1f757dc5ea53458991fe2bfbef7c66db5b7915599aefa547fed2d106c6f21'],
  ['boardmarker-green.png', 'ce2cc7c6d98df77ffbcd56bafe3416b2d03183aa76778869001c9cc087b4cca9'],
  ['boardmarker-orange.png', '71495797092fe029a70c686d83e2c2eda9a186c5d7d49b7cb1d3c545228960a7'],
  ['boardmarker-purple.png', '0641fd613549e956f9d95699ecbf56d6c557b5d93aa5201df1cbb643d7296a75'],
  ['boardmarker-red.png', 'f56f656ac5d1ae18e281ddd01c89d4d6a418b81d599a1e456853688f1d0af998'],
  ['boardmarker-yellow.png', 'b650a374ca94ee2759fc4d1b9692f54a418d8faceee6663731fc7f4873c363ee'],
  ['chalk-white.png', '6378a85ebb52e555d0e62b5eeca06722215d46e0a9c86650603cfbdee6bd0b99'],
  ['chalk-blue.png', '63cddc729fbbaad11f79118959f9e0ccc735121afce34d357047abc7a3b83ab5'],
  ['chalk-red.png', 'bd0d2e4471757207768cda07589bc3cdc4fb438086e3ae187fb0f1f14ab7e05f'],
  ['chalk-green.png', 'dbc274f5d8c97f3d22a434167fc7316a0de24ae6caa834023cf303b93fac2656'],
  ['chalk-orange.png', '32d61a0304af75d17631b9d5648a5774ad20ef6e80d92525a6b2dc06fcbb499f'],
  ['chalk-purple.png', 'ed347b7356ddd84e2b118ed4bc5eb7e17fa2d622ca09907847f4e2a6b9d89a60'],
  ['chalk-yellow.png', '69383f686134a2b6fcbc1c6d2fc466b3c38ced6b98454ff3832e638d2000d2d1'],
]

const remoteSpecs = [
  [
    'reveal.js-menu@2.1.0/menu.js',
    'reveal-plugins/menu/menu.js',
    '975e1d92515c5b99966abeb0ffd29a5b47d655eadfde662bed6b74fab5f31400',
  ],
  [
    'reveal.js-menu@2.1.0/menu.css',
    'reveal-plugins/menu/menu.css',
    'd1f53c1ca2da4e38337da57d0a04aa6ec37c8a5037ce8eb32b533aae58142ddf',
  ],
  [
    'reveal.js-plugins@4.6.0/chalkboard/plugin.js',
    'reveal-plugins/chalkboard/plugin.js',
    'd5bf7561a8403d88e71c9a5926b24d5b9d40b9dbb3c05af5421078030fc42f5b',
  ],
  [
    'reveal.js-plugins@4.6.0/customcontrols/plugin.js',
    'reveal-plugins/customcontrols/plugin.js',
    '6abed8a29653e85cb1d214111f96bbad4d9776320ea3f627135d06c0c1590724',
  ],
  [
    'reveal.js-plugins@4.6.0/customcontrols/style.css',
    'reveal-plugins/customcontrols/style.css',
    '9f8f88a5bf34ffd7636c8f5a30de7e6a469c22627c396e1773d7ec0d7ef58ff0',
  ],
  [
    'mermaid@11.12.2/dist/mermaid.min.js',
    'mermaid/mermaid.min.js',
    'd0830a6c05546e9edb8fe20a8f545f3e0dc7c4c3134d584bad9c13a99d7a71e0',
  ],
  ...chalkboardImages.map(([image, sha256]) => [
    `reveal.js-plugins@4.6.0/chalkboard/img/${image}`,
    `reveal-plugins/chalkboard/img/${image}`,
    sha256,
  ]),
]

const remoteItems = remoteSpecs.map(([npmPath, destination, sha256]) => ({
  url: `https://cdn.jsdelivr.net/npm/${npmPath}`,
  fallbackUrls: [`https://unpkg.com/${npmPath}`],
  destination,
  sha256,
}))

async function buildQrCodeBundle(output) {
  await build({
    entryPoints: [getPackagePath('qrcode/lib/browser.js')],
    outfile: output,
    bundle: true,
    format: 'iife',
    globalName: 'QRCode',
    legalComments: 'none',
    minify: true,
    platform: 'browser',
    target: 'es2018',
  })
}

async function main() {
  const generatedDir = path.join(rootDir, '.tmp', `vendor-generated-${process.pid}`)
  const qrCodeBundle = path.join(generatedDir, 'qrcode.min.js')
  fs.rmSync(generatedDir, { force: true, recursive: true })
  fs.mkdirSync(generatedDir, { recursive: true })

  try {
    execFileSync(process.execPath, [path.join(rootDir, 'plugins/animated-counter/build.mjs')], {
      cwd: rootDir,
      stdio: 'inherit',
    })
    await buildQrCodeBundle(qrCodeBundle)
    const localItems = localSpecs.map(([sourceLabel, destination]) => ({
      source: getPackagePath(sourceLabel),
      sourceLabel,
      destination,
    }))
    localItems.push(
      prepareTikzVendor(
        getPackagePath('@drgrice1/tikzjax/dist'),
        path.join(generatedDir, 'tikzjax')
      )
    )
    localItems.push({
      source: qrCodeBundle,
      sourceLabel: 'generated qrcode browser bundle',
      destination: 'qrcode/qrcode.min.js',
    })
    localItems.push(...(await buildEducationRuntime(path.join(generatedDir, 'education'))))
    localItems.push(
      ...(await buildPptxSemanticOutputRuntime(path.join(generatedDir, 'semantic-output')))
    )

    const manifest = await publishVendorAssets({
      rootDir,
      localItems,
      remoteItems,
      requiredPaths: REVEAL_REQUIRED_VENDOR_PATHS,
      metadata: { runtimes: { revealJs: REVEAL_RUNTIME_VERSION } },
    })
    console.log(`Vendor assets ready: ${manifest.files.length} files`)
  } finally {
    fs.rmSync(generatedDir, { force: true, recursive: true })
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}

module.exports = { remoteItems }
