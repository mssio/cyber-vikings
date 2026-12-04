// The Linux CLI question bank. Phones get these as tap-to-answer questions: when a
// bot rate-limits a turret (answer right to recover) and during a breach between
// phases (the whole crew answers one). `answer` indexes `choices`; `explain` is the
// one-line man page shown after an answer and on the end-of-round recap.
// Keep prompts to a few words: players read them mid-battle.

export const QUESTIONS = [
  {
    id: "ps",
    prompt: "list running processes?",
    choices: ["ls", "ps aux", "cd /proc", "chmod"],
    answer: 1,
    explain: "ps aux: list every running process",
  },
  {
    id: "kill",
    prompt: "stop process 4127?",
    choices: ["kill -9 4127", "rm 4127", "stop 4127", "exit 4127"],
    answer: 0,
    explain: "kill -9 PID: force a process to stop",
  },
  {
    id: "ls",
    prompt: "list files in a folder?",
    choices: ["cat", "cd", "ls", "pwd"],
    answer: 2,
    explain: "ls DIR: list the files in a directory",
  },
  {
    id: "ls-a",
    prompt: "show hidden files?",
    choices: ["ls", "ls -a", "ls -h", "ls -r"],
    answer: 1,
    explain: "ls -a: list all files, hidden ones too",
  },
  {
    id: "cd",
    prompt: "go into /var/log?",
    choices: ["mv /var/log", "go /var/log", "ls /var/log", "cd /var/log"],
    answer: 3,
    explain: "cd DIR: change the current directory",
  },
  {
    id: "pwd",
    prompt: "where am I?",
    choices: ["pwd", "whoami", "where", "ls"],
    answer: 0,
    explain: "pwd: print the working directory",
  },
  {
    id: "whoami",
    prompt: "which user am I?",
    choices: ["id -g", "who", "whoami", "users"],
    answer: 2,
    explain: "whoami: print your user name",
  },
  {
    id: "cat",
    prompt: "print a whole file?",
    choices: ["head", "cat", "touch", "wc"],
    answer: 1,
    explain: "cat FILE: print a file's contents",
  },
  {
    id: "grep",
    prompt: "find lines with 'key'?",
    choices: ["find key", "cat key", "grep key", "sed key"],
    answer: 2,
    explain: "grep TEXT FILE: show lines that match",
  },
  {
    id: "grep-i",
    prompt: "grep, ignore case?",
    choices: ["grep -v", "grep -i", "grep -c", "grep -n"],
    answer: 1,
    explain: "grep -i: match ignoring upper/lower case",
  },
  {
    id: "pipe",
    prompt: "what does | do?",
    choices: ["runs both", "output → input", "saves a file", "means OR"],
    answer: 1,
    explain: "a | b: pipe a's output into b's input",
  },
  {
    id: "redirect",
    prompt: "save output to a file?",
    choices: ["cmd > f", "cmd < f", "cmd | f", "cmd & f"],
    answer: 0,
    explain: "cmd > FILE: write output to a file",
  },
  {
    id: "head",
    prompt: "first 10 lines?",
    choices: ["tail", "head", "less", "cut"],
    answer: 1,
    explain: "head FILE: show the first 10 lines",
  },
  {
    id: "tail-f",
    prompt: "watch a log live?",
    choices: ["cat -f", "head -f", "tail -f", "watch"],
    answer: 2,
    explain: "tail -f FILE: follow a growing file",
  },
  {
    id: "chmod",
    prompt: "make a script runnable?",
    choices: ["chown +x", "chmod +x", "exec", "run +x"],
    answer: 1,
    explain: "chmod +x FILE: make a file executable",
  },
  {
    id: "chown",
    prompt: "change a file's owner?",
    choices: ["chmod", "su", "chown", "mv"],
    answer: 2,
    explain: "chown USER FILE: change a file's owner",
  },
  {
    id: "rm-rf",
    prompt: "delete a folder + contents?",
    choices: ["rm -rf", "mv", "cat", "rmdir"],
    answer: 0,
    explain: "rm -rf DIR: delete a folder and its contents",
  },
  {
    id: "mv",
    prompt: "rename a file?",
    choices: ["cp", "rn", "ln", "mv"],
    answer: 3,
    explain: "mv A B: move or rename a file",
  },
  {
    id: "cp",
    prompt: "copy a file?",
    choices: ["cp", "mv", "dd", "cat"],
    answer: 0,
    explain: "cp A B: copy a file",
  },
  {
    id: "mkdir",
    prompt: "make a folder?",
    choices: ["touch", "mkdir", "cd", "new"],
    answer: 1,
    explain: "mkdir DIR: make a new directory",
  },
  {
    id: "touch",
    prompt: "make an empty file?",
    choices: ["mkdir", "cat", "touch", "echo"],
    answer: 2,
    explain: "touch FILE: create an empty file",
  },
  {
    id: "sudo",
    prompt: "run as root?",
    choices: ["root", "admin", "sudo", "su -f"],
    answer: 2,
    explain: "sudo CMD: run a command as root",
  },
  {
    id: "sudo-bang",
    prompt: "redo last cmd as root?",
    choices: ["sudo !!", "sudo ..", "sudo -r", "sudo last"],
    answer: 0,
    explain: "sudo !!: rerun the last command with sudo",
  },
  {
    id: "man",
    prompt: "read a command's manual?",
    choices: ["help", "man", "info --x", "?"],
    answer: 1,
    explain: "man CMD: open a command's manual",
  },
  {
    id: "find",
    prompt: "search files by name?",
    choices: ["grep", "ls -R", "find", "locate -r"],
    answer: 2,
    explain: "find DIR -name X: search for files by name",
  },
  {
    id: "top",
    prompt: "live CPU and memory?",
    choices: ["top", "ps", "df", "free -f"],
    answer: 0,
    explain: "top: live view of processes and load",
  },
  {
    id: "df",
    prompt: "free disk space?",
    choices: ["du -h", "df -h", "free -h", "ls -h"],
    answer: 1,
    explain: "df -h: free space on each disk",
  },
  {
    id: "du",
    prompt: "size of a folder?",
    choices: ["df -h", "size", "wc", "du -sh"],
    answer: 3,
    explain: "du -sh DIR: total size of a folder",
  },
  {
    id: "curl",
    prompt: "download a URL?",
    choices: ["curl -O", "ssh", "ping", "cp"],
    answer: 0,
    explain: "curl -O URL: download a file",
  },
  {
    id: "ssh",
    prompt: "log in to a server?",
    choices: ["ftp", "ssh", "curl", "login"],
    answer: 1,
    explain: "ssh USER@HOST: log in to a remote machine",
  },
  {
    id: "ping",
    prompt: "is a host up?",
    choices: ["ssh", "ping", "cd", "who"],
    answer: 1,
    explain: "ping HOST: check a host answers",
  },
  {
    id: "wc-l",
    prompt: "count lines in a file?",
    choices: ["wc -l", "cat -n", "count", "head -c"],
    answer: 0,
    explain: "wc -l FILE: count the lines in a file",
  },
  {
    id: "history",
    prompt: "your past commands?",
    choices: ["last", "history", "log", "echo"],
    answer: 1,
    explain: "history: list your previous commands",
  },
]

const byId = new Map(QUESTIONS.map((q) => [q.id, q]))

/** The question with this id, or undefined. */
export const questionById = (id) => byId.get(id)

/**
 * A random question, avoiding `exclude` (an id or a list of ids) when it can.
 *
 * @param {string|string[]} [exclude]
 * @param {() => number} [random]
 */
export function pickQuestion(exclude = [], random = Math.random) {
  const skip = new Set([exclude].flat())
  const pool = QUESTIONS.filter((q) => !skip.has(q.id))
  const from = pool.length ? pool : QUESTIONS
  return from[Math.floor(random() * from.length)]
}
