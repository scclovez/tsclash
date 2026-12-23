import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { ProxyAgent, fetch as undiciFetch } from 'undici'

const CORE_DIR = path.resolve(process.cwd(), 'resources', 'core')
const TARGET_EXE = path.join(CORE_DIR, 'mihomo.exe')

function parseArgs(argv) {
  const args = { from: '', mirror: process.env.GITHUB_MIRROR || '' }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--from' && argv[i + 1]) {
      args.from = argv[++i]
    } else if (argv[i] === '--mirror' && argv[i + 1]) {
      args.mirror = argv[++i]
    }
  }
  return args
}

function getDispatcher() {
  const proxyUrl = process.env.HTTPS_PROXY || process.env.HTTP_PROXY || process.env.https_proxy || process.env.http_proxy
  return proxyUrl ? new ProxyAgent(proxyUrl) : undefined
}

function applyMirror(url, mirror) {
  if (!mirror) return url
  const cleanMirror = mirror.replace(/\/+$/, '')
  return `${cleanMirror}/${url}`
}

async function downloadFile(url, destPath, mirror, dispatcher) {
  const finalUrl = applyMirror(url, mirror)
  console.log(`下载: ${finalUrl}`)
  const res = await undiciFetch(finalUrl, {
    dispatcher,
    redirect: 'follow',
    headers: { 'User-Agent': 'tsclash-core-setup/1.0' }
  })
  if (!res.ok) {
    throw new Error(`下载失败 (${res.status} ${res.statusText}): ${finalUrl}`)
  }
  const buf = Buffer.from(await res.arrayBuffer())
  fs.mkdirSync(path.dirname(destPath), { recursive: true })
  fs.writeFileSync(destPath, buf)
  console.log(`已保存: ${destPath} (${(buf.length / 1024 / 1024).toFixed(2)} MB)`)
}

async function main() {
  fs.mkdirSync(CORE_DIR, { recursive: true })
  const args = parseArgs(process.argv.slice(2))

  if (args.from) {
    const src = path.resolve(args.from)
    if (!fs.existsSync(src)) {
      throw new Error(`找不到指定的本地内核文件: ${src}`)
    }
    fs.copyFileSync(src, TARGET_EXE)
    console.log(`已复制本地内核到: ${TARGET_EXE}`)
    console.log('完成。若需要 geoip.metadb / geosite.dat，请不带 --from 重新运行或手动放入 resources/core/。')
    return
  }

  const dispatcher = getDispatcher()
  try {
    console.log('正在查询 MetaCubeX/mihomo 最新版本...')
    const releaseRes = await undiciFetch('https://api.github.com/repos/MetaCubeX/mihomo/releases/latest', {
      dispatcher,
      headers: {
        'User-Agent': 'tsclash-core-setup/1.0',
        Accept: 'application/vnd.github+json'
      }
    })
    if (!releaseRes.ok) {
      throw new Error(`查询最新版本失败 (${releaseRes.status}): 可尝试设置 HTTPS_PROXY 或使用 --from <本地mihomo.exe>`)
    }
    const release = await releaseRes.json()
    const assets = Array.isArray(release.assets) ? release.assets : []

    const asset =
      assets.find((a) => /^mihomo-windows-amd64-compatible-.*\.zip$/i.test(a.name)) ||
      assets.find((a) => /^mihomo-windows-amd64-v\d+.*\.zip$/i.test(a.name)) ||
      assets.find((a) => /^mihomo-windows-amd64-.*\.zip$/i.test(a.name))

    if (!asset) {
      throw new Error(`未在 Release ${release.tag_name} 中找到 Windows amd64 压缩包`)
    }

    const zipPath = path.join(CORE_DIR, asset.name)
    const extractDir = path.join(CORE_DIR, '_extract_tmp')
    await downloadFile(asset.browser_download_url, zipPath, args.mirror, dispatcher)

    fs.rmSync(extractDir, { recursive: true, force: true })
    fs.mkdirSync(extractDir, { recursive: true })

    console.log('正在解压 mihomo.exe...')
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`
      ],
      { stdio: 'inherit' }
    )

    const extracted = fs.readdirSync(extractDir).find((f) => f.toLowerCase().endsWith('.exe'))
    if (!extracted) {
      throw new Error('解压后的目录中未找到 .exe 文件')
    }
    fs.copyFileSync(path.join(extractDir, extracted), TARGET_EXE)
    fs.rmSync(extractDir, { recursive: true, force: true })
    fs.rmSync(zipPath, { force: true })
    console.log(`内核已就绪: ${TARGET_EXE} (${release.tag_name})`)

    // Download GeoIP / GeoSite databases
    const geoAssets = [
      {
        name: 'geoip.metadb',
        url: 'https://github.com/MetaCubeX/meta-rules-dat/releases/latest/download/geoip.metadb'
      },
      {
        name: 'geosite.dat',
        url: 'https://github.com/MetaCubeX/meta-rules-dat/releases/latest/download/geosite.dat'
      }
    ]

    for (const geo of geoAssets) {
      try {
        await downloadFile(geo.url, path.join(CORE_DIR, geo.name), args.mirror, dispatcher)
      } catch (err) {
        console.warn(`警告: ${geo.name} 下载失败 (${err.message})，tsclash 运行时会自动降级以避免内核报错。`)
      }
    }

    console.log('\n全部准备完成！现在可以运行 pnpm dev 启动 tsclash。')
  } finally {
    if (dispatcher) {
      await dispatcher.close().catch(() => {})
    }
  }
}

main().catch((err) => {
  console.error(`\n[core:setup 失败] ${err.message}`)
  console.error('提示: 你也可以复用本地已有内核：pnpm core:setup -- --from "C:\\path\\to\\mihomo.exe"')
  process.exit(1)
})
