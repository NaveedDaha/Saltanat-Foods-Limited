export interface DeskState {
  product: string;
  weight: string;
  rejectedWeight: string;
  buyer: string;
  name: string;
  phone: string;
  address: string;
  interest: string;
  notifyOnly: boolean;
  suggestedName: string;
  declinedSuggestion: boolean;
  greeted: boolean;
}

export interface Chip {
  label: string;
  send: string;
}

export interface Speech {
  messages: string[];
  chips: Chip[];
  complete: boolean;
  handoff: string | null;
}

export interface Turn {
  state: DeskState;
  speech: Speech;
}

export function emptyState(): DeskState;
export function start(): Turn;
export function turn(state: DeskState, text: string, channel: "web" | "whatsapp"): Turn;
export function fillGaps(state: DeskState, extra: Record<string, string> | null): DeskState;
export function handoffText(state: DeskState): string;
export function messageFromFields(fields: {
  name?: string;
  phone?: string;
  buyer?: string;
  product?: string;
  weight?: string;
  address?: string;
}): string;
