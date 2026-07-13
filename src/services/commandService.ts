import type { AppCommand } from "../app/routes";

type CommandHandler = () => void | Promise<void>;

const handlers = new Map<AppCommand, CommandHandler>();

export function registerCommand(command: AppCommand, handler: CommandHandler): () => void {
  handlers.set(command, handler);
  return () => {
    if (handlers.get(command) === handler) {
      handlers.delete(command);
    }
  };
}

export async function runCommand(command: AppCommand): Promise<void> {
  const handler = handlers.get(command);
  if (!handler) {
    console.warn(`No handler registered for command: ${command}`);
    return;
  }
  await handler();
}

export function hasCommand(command: AppCommand): boolean {
  return handlers.has(command);
}
