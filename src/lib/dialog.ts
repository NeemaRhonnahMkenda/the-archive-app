// src/lib/dialog.ts
// The app's own pop-ups (instead of the phone's plain alerts), shown by <DialogHost />.
//
//   showAlert("Delete this note?", "This can't be undone.", [
//     { text: "Keep it", style: "cancel" },
//     { text: "Delete", style: "destructive", onPress: remove },
//   ]);
//
// Works like React Native's Alert.alert, plus an optional icon and tone.
//   const ok = await confirmDialog({ title: "Sign out?", confirmText: "Sign out", tone: "danger" });

export type DialogButton = {
  text: string;
  style?: "default" | "cancel" | "destructive";
  onPress?: () => void;
};
export type DialogIcon =
  | "leave"
  | "delete"
  | "warning"
  | "info"
  | "lock"
  | "link"
  | "signout"
  | "success";
export type DialogTone = "default" | "danger";

export interface DialogRequest {
  id: number;
  title: string;
  message?: string;
  buttons: DialogButton[];
  icon: DialogIcon;
  tone: DialogTone;
  cancelable: boolean;
  onDismiss?: () => void;
}

type Listener = (queue: DialogRequest[]) => void;
let queue: DialogRequest[] = [];
const listeners = new Set<Listener>();
let nextId = 1;

export function subscribeDialogs(fn: Listener) {
  listeners.add(fn);
  fn(queue);
  return () => {
    listeners.delete(fn);
  };
}
const emit = () => listeners.forEach((fn) => fn(queue));

/** Takes the dialog off screen (the host calls this once it has animated out) */
export function closeDialog(id: number) {
  queue = queue.filter((d) => d.id !== id);
  emit();
}

/** Picks a fitting icon from the words, unless one is given */
function guessIcon(title: string, buttons: DialogButton[]): DialogIcon {
  const t = `${title} ${buttons.map((b) => b.text).join(" ")}`.toLowerCase();
  if (/sign out/.test(t)) return "signout";
  if (/leave|exit/.test(t)) return "leave";
  if (/delete|remove|discard/.test(t)) return "delete";
  if (/access|permission|allow/.test(t)) return "lock";
  if (/link/.test(t)) return "link";
  if (/fail|couldn|can't|too big|still not/.test(t)) return "warning";
  return "info";
}

/** Same arguments as Alert.alert */
export function showAlert(
  title: string,
  message?: string,
  buttons?: DialogButton[],
  options?: {
    cancelable?: boolean;
    onDismiss?: () => void;
    icon?: DialogIcon;
    tone?: DialogTone;
  },
) {
  const list = buttons?.length ? buttons : [{ text: "OK" }];
  const destructive = list.some((b) => b.style === "destructive");
  queue = [
    ...queue,
    {
      id: nextId++,
      title,
      message,
      buttons: list,
      icon: options?.icon ?? guessIcon(title, list),
      tone: options?.tone ?? (destructive ? "danger" : "default"),
      cancelable: options?.cancelable ?? true,
      onDismiss: options?.onDismiss,
    },
  ];
  emit();
}

/** Resolves true for the confirm button, false for cancel or tapping outside */
export function confirmDialog(opts: {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  tone?: DialogTone;
  icon?: DialogIcon;
}) {
  return new Promise<boolean>((resolve) => {
    showAlert(
      opts.title,
      opts.message,
      [
        {
          text: opts.cancelText ?? "Cancel",
          style: "cancel",
          onPress: () => resolve(false),
        },
        {
          text: opts.confirmText ?? "OK",
          style: opts.tone === "danger" ? "destructive" : "default",
          onPress: () => resolve(true),
        },
      ],
      { icon: opts.icon, tone: opts.tone, onDismiss: () => resolve(false) },
    );
  });
}
