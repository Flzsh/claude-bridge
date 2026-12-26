// Starting bash from another program. Git Bash on Windows takes the line it is started with apart once more, and in a word
// without a space it reads a ', a line end, {a,b}, * and a first ~ or @ as signs: C:/Users/O'Brien, a note in Chinese of two
// lines. Such words go inside one quoted line, which bash then reads as they were. core/console.ts has the same for the app.
const signs = /^[~@]|['*?[(){}\r\n]/
const quoted = word => `'${word.replace(/'/g, "'\\''")}'`
export const bashWords = words =>
  words.some(word => signs.test(word) && !/[ \t"]/.test(word)) ? ['-c', `exec "$BASH" ${words.map(quoted).join(' ')}`] : words
