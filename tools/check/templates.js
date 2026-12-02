// 컴포넌트 템플릿을 Angular 컴파일러로 미리 파싱한다.
// Tabby는 플러그인 템플릿을 실행 시점(JIT)에 컴파일하므로, 템플릿 오류 하나가 Tabby 시작 자체를 막는다
// (PR #5에서 실제로 발생). 빌드는 통과하므로 CI에서 따로 검사한다.
const fs = require('fs')
const path = require('path')
const { parseTemplate } = require('@angular/compiler')

const dir = path.join(__dirname, '..', '..', 'src', 'components')
let failed = 0
for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.ts'))) {
    const src = fs.readFileSync(path.join(dir, file), 'utf8')
    const m = src.match(/template:\s*`([\s\S]*?)`/)
    if (!m) {
        continue
    }
    if (m[1].includes('${')) {
        console.error(`${file}: 템플릿에 \${} 보간이 있으면 정적 검사를 할 수 없습니다`)
        failed++
        continue
    }
    const { errors } = parseTemplate(m[1], file, { preserveWhitespaces: false })
    if (errors?.length) {
        failed++
        console.error(`${file}:`)
        for (const e of errors) {
            console.error('  ' + e.toString().split('\n')[0])
        }
    } else {
        console.log(`${file}: ok`)
    }
}
process.exit(failed ? 1 : 0)
