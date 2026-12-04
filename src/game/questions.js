// The Linux CLI question bank. Phones get these as tap-to-answer questions: when a
// bot rate-limits a turret (answer right to recover) and during a breach between
// phases (the whole crew answers one). `answer` indexes `choices`; `explain` is the
// one-line man page shown after an answer and on the end-of-round recap.

export const QUESTIONS = [
  {
    id: "ps",
    prompt: "which command lists every process running on OMNIMIND's nodes?",
    choices: ["ls", "ps aux", "cd /proc", "chmod"],
    answer: 1,
    explain: "ps aux: list every running process",
  },
  {
    id: "kill",
    prompt: "a crawler bot runs as PID 4127. how do you stop it for good?",
    choices: ["kill -9 4127", "rm 4127", "stop 4127", "exit 4127"],
    answer: 0,
    explain: "kill -9 PID: force a process to stop",
  },
  {
    id: "ls",
    prompt: "which command lists the files in the training data folder?",
    choices: ["cat /data", "cd /data", "ls /data", "pwd /data"],
    answer: 2,
    explain: "ls DIR: list the files in a directory",
  },
  {
    id: "ls-a",
    prompt: "the AI hides its config in dotfiles. which shows hidden files?",
    choices: ["ls", "ls -a", "ls -h", "ls -r"],
    answer: 1,
    explain: "ls -a: list all files, hidden ones too",
  },
  {
    id: "cd",
    prompt: "how do you move into the /var/log directory?",
    choices: ["mv /var/log", "go /var/log", "ls /var/log", "cd /var/log"],
    answer: 3,
    explain: "cd DIR: change the current directory",
  },
  {
    id: "pwd",
    prompt: "you got a shell on the boss. which command shows where you are?",
    choices: ["pwd", "whoami", "where", "ls"],
    answer: 0,
    explain: "pwd: print the working directory",
  },
  {
    id: "whoami",
    prompt: "which command shows the user you are logged in as?",
    choices: ["id -g", "who", "whoami", "users"],
    answer: 2,
    explain: "whoami: print your user name",
  },
  {
    id: "cat",
    prompt: "which command prints the whole contents of weights.txt?",
    choices: [
      "head -1 weights.txt",
      "cat weights.txt",
      "touch weights.txt",
      "wc weights.txt",
    ],
    answer: 1,
    explain: "cat FILE: print a file's contents",
  },
  {
    id: "grep",
    prompt: "find the lines containing 'password' in config.yml:",
    choices: [
      "find password config.yml",
      "cat password",
      "grep password config.yml",
      "sed password",
    ],
    answer: 2,
    explain: "grep TEXT FILE: show lines that match",
  },
  {
    id: "grep-i",
    prompt: "grep for 'error' but match ERROR and Error too:",
    choices: [
      "grep -v error",
      "grep -i error",
      "grep -c error",
      "grep -n error",
    ],
    answer: 1,
    explain: "grep -i: match ignoring upper/lower case",
  },
  {
    id: "pipe",
    prompt: "what does the | in  ps aux | grep gpu  do?",
    choices: [
      "runs both at once",
      "sends ps output into grep",
      "saves to a file",
      "means OR",
    ],
    answer: 1,
    explain: "a | b: pipe a's output into b's input",
  },
  {
    id: "redirect",
    prompt: "which saves the process list into procs.txt?",
    choices: [
      "ps aux > procs.txt",
      "ps aux < procs.txt",
      "ps aux | procs.txt",
      "ps aux & procs.txt",
    ],
    answer: 0,
    explain: "cmd > FILE: write output to a file",
  },
  {
    id: "head",
    prompt: "which shows only the first 10 lines of train.log?",
    choices: [
      "tail train.log",
      "head train.log",
      "less train.log",
      "cut train.log",
    ],
    answer: 1,
    explain: "head FILE: show the first 10 lines",
  },
  {
    id: "tail-f",
    prompt: "watch new lines arrive in the AI's training log live:",
    choices: [
      "cat -f train.log",
      "head -f train.log",
      "tail -f train.log",
      "watch train.log",
    ],
    answer: 2,
    explain: "tail -f FILE: follow a growing file",
  },
  {
    id: "chmod",
    prompt: "make exploit.sh executable so you can run it:",
    choices: [
      "chown +x exploit.sh",
      "chmod +x exploit.sh",
      "exec exploit.sh",
      "run +x exploit.sh",
    ],
    answer: 1,
    explain: "chmod +x FILE: make a file executable",
  },
  {
    id: "chown",
    prompt: "give the file model.bin to the user 'crew':",
    choices: [
      "chmod crew model.bin",
      "su crew model.bin",
      "chown crew model.bin",
      "mv crew model.bin",
    ],
    answer: 2,
    explain: "chown USER FILE: change a file's owner",
  },
  {
    id: "rm-rf",
    prompt: "delete the AI's training data folder and everything in it:",
    choices: [
      "rm -rf /data/train",
      "mv /data/train /tmp",
      "cat /data/train",
      "rmdir /data",
    ],
    answer: 0,
    explain: "rm -rf DIR: delete a folder and its contents",
  },
  {
    id: "mv",
    prompt: "rename model.bin to model.old:",
    choices: [
      "cp model.bin model.old",
      "rn model.bin model.old",
      "ln model.bin model.old",
      "mv model.bin model.old",
    ],
    answer: 3,
    explain: "mv A B: move or rename a file",
  },
  {
    id: "cp",
    prompt: "make a copy of weights.bin called backup.bin:",
    choices: [
      "cp weights.bin backup.bin",
      "mv weights.bin backup.bin",
      "dd weights.bin",
      "cat backup.bin",
    ],
    answer: 0,
    explain: "cp A B: copy a file",
  },
  {
    id: "mkdir",
    prompt: "create a folder called loot for the stolen weights:",
    choices: ["touch loot", "mkdir loot", "cd loot", "new loot"],
    answer: 1,
    explain: "mkdir DIR: make a new directory",
  },
  {
    id: "touch",
    prompt: "create an empty file called flag.txt:",
    choices: [
      "mkdir flag.txt",
      "cat flag.txt",
      "touch flag.txt",
      "echo flag.txt",
    ],
    answer: 2,
    explain: "touch FILE: create an empty file",
  },
  {
    id: "sudo",
    prompt: "'permission denied'. which runs the command as root?",
    choices: ["root cmd", "admin cmd", "sudo cmd", "su cmd -f"],
    answer: 2,
    explain: "sudo CMD: run a command as root",
  },
  {
    id: "sudo-bang",
    prompt: "you forgot sudo. which reruns the last command as root?",
    choices: ["sudo !!", "sudo ..", "sudo -r", "sudo last"],
    answer: 0,
    explain: "sudo !!: rerun the last command with sudo",
  },
  {
    id: "man",
    prompt: "how do you read the manual for the find command?",
    choices: ["help find", "man find", "info --find", "find ?"],
    answer: 1,
    explain: "man CMD: open a command's manual",
  },
  {
    id: "find",
    prompt: "search the whole disk for files named secrets.env:",
    choices: [
      "grep / secrets.env",
      "ls -R secrets.env",
      "find / -name secrets.env",
      "locate -r /",
    ],
    answer: 2,
    explain: "find DIR -name X: search for files by name",
  },
  {
    id: "top",
    prompt: "which shows live CPU and memory use of the GPU nodes?",
    choices: ["top", "ps", "df", "free -f"],
    answer: 0,
    explain: "top: live view of processes and load",
  },
  {
    id: "df",
    prompt: "is OMNIMIND's disk full? which shows free disk space?",
    choices: ["du -h", "df -h", "free -h", "ls -h"],
    answer: 1,
    explain: "df -h: free space on each disk",
  },
  {
    id: "du",
    prompt: "how big is the /data/train folder?",
    choices: [
      "df -h /data/train",
      "size /data/train",
      "wc /data/train",
      "du -sh /data/train",
    ],
    answer: 3,
    explain: "du -sh DIR: total size of a folder",
  },
  {
    id: "curl",
    prompt: "download http://omni.ai/model.bin from the terminal:",
    choices: [
      "curl -O http://omni.ai/model.bin",
      "ssh http://omni.ai",
      "ping omni.ai/model.bin",
      "cp http://omni.ai/model.bin",
    ],
    answer: 0,
    explain: "curl -O URL: download a file",
  },
  {
    id: "ssh",
    prompt: "log in to the server core.omni.ai as root:",
    choices: [
      "ftp root core.omni.ai",
      "ssh root@core.omni.ai",
      "curl root@core.omni.ai",
      "login core.omni.ai",
    ],
    answer: 1,
    explain: "ssh USER@HOST: log in to a remote machine",
  },
  {
    id: "ping",
    prompt: "is the host core.omni.ai reachable at all?",
    choices: [
      "ssh core.omni.ai",
      "ping core.omni.ai",
      "cd core.omni.ai",
      "who core.omni.ai",
    ],
    answer: 1,
    explain: "ping HOST: check a host answers",
  },
  {
    id: "wc-l",
    prompt: "count the lines in requests.log:",
    choices: [
      "wc -l requests.log",
      "cat -n requests.log",
      "count requests.log",
      "head -c requests.log",
    ],
    answer: 0,
    explain: "wc -l FILE: count the lines in a file",
  },
  {
    id: "history",
    prompt: "which shows the commands you typed earlier?",
    choices: ["last", "history", "log", "echo $CMD"],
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
