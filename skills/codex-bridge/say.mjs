// What a command does, in a few plain words: the owner reads "Read habits.mjs",
// not a PowerShell line. Anything it does not know is shown as it was run.

const clip = (text, length) => [...text].slice(0, length).join('')
const base = path => path.replace(/["']/g, '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? ''

/** The command itself, without the shell it was handed to and the folder it ran in. */
export function bare(line) {
  const wrapper = /^(?:"[^"]+"|'[^']+'|\S+)\s+(?:-Command|-[a-z]*c[a-z]*)\s+/i.exec(line)
  if (!wrapper || !/(?:powershell|pwsh|bash)(?:\.exe)?["']?\s/i.test(wrapper[0])) return line.trim()
  const wrapped = line.slice(wrapper[0].length).replace(/(.*["']) in (?:[A-Za-z]:[\\/]|[\\/]).*$/, '$1')
  const quote = wrapped[0]
  if (quote !== '"' && quote !== "'") return wrapped.trim()
  // a command of several lines closes its quote further down
  return (wrapped.endsWith(quote) && wrapped.length > 1 ? wrapped.slice(1, -1) : wrapped.slice(1)).trim()
}

/** A text of several lines starts here: what it is for shows only below. */
export const opens = command => /(?:^|\s)@["']$/.test(command) || /<<-?\s*["']?\w+["']?$/.test(command)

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
  const parts = command.split(/;|&&/).map(part => part.trim()).filter(Boolean)
  const work = parts.find(part => !/^(?:\$[\w:]+\s*=|cd |Set-Location|Get-Location|pwd|export )/i.test(part)) ?? parts[0] ?? command
  const verb = work.split(/\s/)[0].toLowerCase()
  if (/^(?:get-content|gc|cat|type|head|tail|sed|nl|bat)$/.test(verb) && !/\s-i\b/.test(work)) return `Read ${files(work.split('|')[0]) || 'a file'}`
  if (/^(?:get-childitem|gci|ls|dir|tree|find)$/.test(verb) || /^rg --files/.test(work)) return 'Look through the files'
  if (/^(?:rg|grep|select-string|findstr)$/.test(verb)) {
    const what = /(?:"([^"]+)"|'([^']+)')/.exec(work)
    return what ? `Search for ${clip(what[1] ?? what[2], 40)}` : 'Search the files'
  }
  if (/^git (?:status|diff|log|show)\b/.test(work)) return `Look at git ${work.split(/\s/)[1]}`
  if (/^(?:set-content|add-content|out-file)$/.test(verb)) return `Write ${files(work) || 'a file'}`
  return `Run ${clip(work, 56)}`
}

/** A script turns out to change a file: a patch names it at its top, a text written to a file at its end. */
export function patched(line) {
  const end = /@\s*\|\s*(?:Set-Content|Add-Content|Out-File)\s+(?:-\w+\s+)*("[^"]+"|'[^']+'|[^\s"']+)/i.exec(line)
  if (end) return `Write ${base(end[1])}`
  const file = /^\*\*\* (Update|Add|Delete) File: (.+)$/.exec(line.trim())
  return file ? `${{ Update: 'Edit', Add: 'Write', Delete: 'Delete' }[file[1]]} ${base(file[2])}` : null
}
