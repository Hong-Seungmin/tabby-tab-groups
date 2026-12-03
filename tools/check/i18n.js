// 번역 검사 (CI).
// - 템플릿에서 쓰는 t('키')가 영어 목록에 있는지 (코드의 t() 호출은 TypeScript가 검사한다)
// - 각 언어 목록에 영어에 없는 키가 없는지 (복수형 "키|one" 등은 영어 키가 있으면 허용)
// - 자리표시({name} 등)와 HTML 태그(<b>, <code>)가 영어와 같은지
// - 모든 영어 키가 번역되어 있는지 (빠지면 영어로 보이므로 실패로 본다)
const fs = require('fs')
const path = require('path')
const ts = require('typescript')

const root = path.join(__dirname, '..', '..')
const i18nDir = path.join(root, 'src', 'i18n')

function load (file) {
    const src = fs.readFileSync(path.join(i18nDir, file), 'utf8')
    const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText
    const m = { exports: {} }
    new Function('module', 'exports', 'require', js)(m, m.exports, () => ({}))
    return Object.values(m.exports)[0]
}

const placeholders = s => [...s.matchAll(/\{(\w+)\}/g)].map(x => x[1]).sort().join(',')
const tags = s => [...s.matchAll(/<\/?(\w+)[^>]*>/g)].map(x => x[0].replace(/\s.*>/, '>')).sort().join('')

const en = load('en.ts')
const enKeys = new Set(Object.keys(en))
const baseKeys = new Set([...enKeys].map(k => k.split('|')[0]))
let failed = 0
const fail = msg => { failed++; console.error('  ' + msg) }

// 템플릿의 t('키')
for (const file of fs.readdirSync(path.join(root, 'src', 'components'))) {
    const src = fs.readFileSync(path.join(root, 'src', 'components', file), 'utf8')
    for (const m of src.matchAll(/\bt\('([^']+)'/g)) {
        if (!enKeys.has(m[1])) {
            fail(`${file}: unknown key '${m[1]}'`)
        }
    }
}

const files = fs.readdirSync(i18nDir).filter(f => f.endsWith('.ts') && !['index.ts', 'en.ts'].includes(f))
for (const file of files) {
    const cat = load(file)
    let missing = 0
    for (const [key, value] of Object.entries(cat)) {
        const base = key.split('|')[0]
        if (!baseKeys.has(base)) {
            fail(`${file}: unknown key '${key}'`)
            continue
        }
        if (typeof value !== 'string' || !value.trim()) {
            fail(`${file}: empty value for '${key}'`)
            continue
        }
        const ref = en[key] ?? en[base]
        // 복수형 변형은 {count}를 넣거나 뺄 수 있다 (ru·pt의 "one"은 21·0 같은 수도 포함한다)
        const variant = key.includes('|')
        const ph = v => variant ? placeholders(v).split(',').filter(x => x && x !== 'count').join(',') : placeholders(v)
        if (ph(value) !== ph(ref)) {
            fail(`${file}: '${key}' placeholders ${placeholders(value) || '-'} ≠ en ${placeholders(ref) || '-'}`)
        }
        if (tags(value) !== tags(ref)) {
            fail(`${file}: '${key}' HTML tags differ from en`)
        }
    }
    for (const key of baseKeys) {
        if (cat[key] === undefined) {
            missing++
            if (missing <= 5) {
                fail(`${file}: missing '${key}'`)
            }
        }
    }
    console.log(`${file}: ${Object.keys(cat).length} entries, ${missing} missing`)
}
process.exit(failed ? 1 : 0)
