import readline from "node:readline/promises";

export async function confirmAction(message, phrase = "yes") {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("This operation requires an interactive terminal for explicit approval.");
  }

  const terminal = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const response = await terminal.question(`${message}\nType "${phrase}" to continue: `);
    return response.trim() === phrase;
  } finally {
    terminal.close();
  }
}
