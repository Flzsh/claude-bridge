// What a command does, in a few plain words: the owner reads "Read habits.mjs",
// not a PowerShell line. Anything it does not know is shown as it was run.

const clip = (text, length) => [...text].slice(0, length).join('')
const base = path => path.replace(/["']/g, '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? ''

/** The command itself, without the shell it was handed to and the folder it ran in. */
export function bare(line) {
  const wrapper = /^(?:"[^"]+"|'[^']+'|\S+)\s+(?:-(?:No\w+|ExecutionPolicy\s+\w+)\s+)*(?:-Command|-[a-z]*c[a-z]*)\s+/i.exec(line)
  if (!wrapper || !/(?:powershell|pwsh|bash)(?:\.exe)?["']?\s/i.test(wrapper[0])) return line.trim()
  const wrapped = line.slice(wrapper[0].length).replace(/(.*["']) in (?:[A-Za-z]:[\\/]|[\\/]).*$/, '$1')
  // 'one'"two" side by side are one command, and a command of several lines closes its quote further down
  return /^["']/.test(wrapped) ? wrapped.replace(/'([^']*)(?:'|$)|"((?:[^"\\]|\\.)*)(?:"|$)/g, (_, one, two) => one ?? two.replace(/\\(["\\$`])/g, '$1')).trim() : wrapped.trim()
}

/** The single commands of a line. A loop, a test and a helper are looked into; a program goes by its name, git without its general options. */
const parts = command => command.replace(/(?:\b(?:foreach|for|while|if)\s*\([^{]*\)|\bfunction\s+[\w-]+\s*(?:\([^{]*\))?)\s*\{/gi, ';').split(/;|&&|\|\|/)
  .map(part => part.trim().replace(/^(?:do|then|else)\s+/, '')
    .replace(/^(?:&\s*)?(?:"([^"]+)"|'([^']+)'|(\S*[\\/]\S*|[\w.-]+))(?=\s|$)/, (all, one, two, three) => (/\.(?:exe|cmd|bat)$|[\\/]\.bin[\\/]|[\\/]s?bin[\\/]/i.test(one ?? two ?? three) ? base(one ?? two ?? three).replace(/\.(?:exe|cmd|bat)$/i, '') : all))
    .replace(/^git\s+(?:(?:--no-[\w-]+|-[cC]\s+\S+)\s+)+/, 'git '))
  .filter(part => /\w/.test(part))
/** Says nothing about the work: a setting, a place, a heading. */
const idle = part => /^(?:\$[\w:.]+\s*[+]?=|\[[\w.]+\]::\w+\s*=|(?:cd|Set-Location|Push-Location|Pop-Location|Get-Location|pwd|export|set|for|throw|Get-Date)\b)/i.test(part)
  || /^(?:(?:Write-Output|Write-Host|echo|printf)\s+)?(?:'[^']*'|"[^"]*"|\$\w+|\([^|]*\))(?:\s*(?:-f\s|=).*)?(?:\s*\})*$/i.test(part)

/** Settings, places, headings: nothing in this line says what is done. */
export const prepares = command => parts(command).every(idle)
/** A script of several lines starts here (a text for a file, or settings first): what it is for shows only below. */
export const opens = command => /(?:^|\s)@["']$/.test(command) || /<<-?\s*["']?\w+["']?$/.test(command) || (/^(?:[$[]|function\b|(?:foreach|for|if)\b)/i.test(command) && prepares(command))

const files = command => {
  const names = (command.match(/(?:"[^"]+"|'[^']+'|[^\s,;|]+)/g) ?? []).slice(1)
    .filter(word => !word.startsWith('-') && /\.[A-Za-z]\w{0,7}["']?$/.test(word)).map(base)
  const more = new Set(names).size - 1
  return names.length ? `${names[0]}${more > 0 ? ` and ${more} more` : ''}` : ''
}

export function say(line) {
  const command = bare(line)
  const into = /<<.*>\s*([^\s<>|&]+)|>\s*([^\s<>|&]+)\s*<</.exec(command)
  if (into) return `Write ${base(into[1] ?? into[2])}`
  if (opens(command)) return 'Run a script'
  // the settings some shells need first say nothing about the work
  const all = parts(command)
  const work = all.find(part => !idle(part)) ?? all[0] ?? command
  const verb = work.split(/\s/)[0].toLowerCase()
  if (/^(?:get-content|gc|cat|type|head|tail|sed|nl|bat)$/.test(verb) && !/\s-i\b/.test(work)) return `Read ${files(work.split('|')[0]) || files(command) || 'a file'}`
  const kept = /^git show\s+(?:\S+\s+)*?[\w./^~-]*:(\S+)/.exec(work)
  if (kept) return `Read ${base(kept[1])}`
  if (/^(?:get-childitem|gci|ls|dir|tree|find)$/.test(verb) || /^rg --files/.test(work)) return 'Look through the files'
  if (/^(?:rg|grep|select-string|findstr)$/.test(verb) || /^git grep\b/.test(work)) {
    const what = /-Pattern\s+(?:"([^"]+)"|'([^']+)')/i.exec(work) ?? /(?:"([^"]+)"|'([^']+)')/.exec(work.replace(/-(?:Literal)?Path\s+(?:"[^"]+"|'[^']+')/gi, ''))
    return what && /\w{3}/.test(what[1] ?? what[2]) ? `Search for ${clip(what[1] ?? what[2], 40)}` : 'Search the files'
  }
  if (/^git (?:status|diff|log|show)\b/.test(work)) return `Look at git ${work.split(/\s/)[1]}`
  if (/^(?:set-content|add-content|out-file)$/.test(verb)) return `Write ${files(work) || 'a file'}`
  if (/^(?:node|python3?|py)\s+(?:-|--eval|-[ecp])(?:\s|$)/.test(work)) return 'Run a script'
  return `Run ${clip(work, 56)}`
}

/** What Claude Code does with one of its tools. */
export function sayTool(name, input = {}) {
  const file = base(String(input.file_path ?? input.notebook_path ?? input.path ?? input.Path ?? input.AbsolutePath ?? ''))
  // Antigravity's own names
  if (name === 'run_command') return say(String(input.CommandLine ?? '').split(/\r?\n/)[0])
  if (/^(read|view)_file/.test(name)) return `Read ${file || 'a file'}`
  if (name === 'list_dir' || name === 'find_by_name') return 'Look through the files'
  if (name === 'grep_search') return input.Query ? `Search for ${clip(String(input.Query), 40)}` : 'Search the files'
  if (name === 'Bash' || name === 'PowerShell') return say(String(input.command ?? '').split(/\r?\n/)[0])
  if (name === 'Read') return `Read ${file || 'a file'}`
  if (name === 'Edit' || name === 'NotebookEdit') return `Edit ${file || 'a file'}`
  if (name === 'Write') return `Write ${file || 'a file'}`
  if (name === 'Glob') return 'Look through the files'
  if (name === 'Grep') return input.pattern ? `Search for ${clip(String(input.pattern), 40)}` : 'Search the files'
  return `Use ${clip(name, 40)}`
}

/** The first line of what an AI says. A reply made for a program (lead.mjs asks for JSON) gives only the sentence in it, or nothing. */
export function told(text) {
  const words = text.trim()
  if (!/^(?:[{[]|```)/.test(words)) return words.split('\n')[0].trim()
  try {
    const { summary, why, findings } = JSON.parse(words.replace(/^```\w*\s*|\s*```$/g, ''))
    const found = Array.isArray(findings) ? (findings.length ? `Found ${findings.length === 1 ? 'one thing' : `${findings.length} things`}` : 'Found nothing wrong') : ''
    return [summary, why, found].find(one => typeof one === 'string' && one.trim())?.trim() ?? ''
  } catch {
    return ''
  }
}

/** A script turns out to change a file: a patch names it at its top, a text written to a file at its end. */
export function patched(line) {
  const end = /@\s*\|\s*(?:Set-Content|Add-Content|Out-File)\s+(?:-\w+\s+)*("[^"]+"|'[^']+'|[^\s"']+)/i.exec(line)
  if (end) return `Write ${base(end[1])}`
  const file = /^\*\*\* (Update|Add|Delete) File: (.+)$/.exec(line.trim())
  return file ? `${{ Update: 'Edit', Add: 'Write', Delete: 'Delete' }[file[1]]} ${base(file[2])}` : null
}
