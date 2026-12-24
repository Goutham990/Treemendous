interface ToastProps {
  message: string;
  visible: boolean;
}

export function Toast({ message, visible }: ToastProps) {
  return (
    <div id="toast" role="status" aria-live="polite" className={visible ? "on" : ""}>
      {message}
    </div>
  );
}
