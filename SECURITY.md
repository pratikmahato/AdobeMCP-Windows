# Security

## Reporting a problem

Please don't open a public issue for a security problem. Use **Security > Report a vulnerability** on this
repository's GitHub page, and include the steps to reproduce it. If that button isn't there, open an issue that only
asks for a private way to get in touch.

## What to know before you use it

- The server runs on your own computer, with your own permissions. It talks to Claude over standard input and output
  and opens no network port.
- `ai_run_script`, `ps_run_script` and `id_run_script` run any ExtendScript they are given, which can read and change
  files. Keep approval prompts on for these tools, and read a script before you allow it.
- Install only from a repository you trust, and read a pull request before you run its branch.

Fixes go into the latest version on `main`.
