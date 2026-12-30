import { useEffect } from 'react';
import { setState, useEditor } from '../store/editor';

export function Toast() {
  const toast = useEditor((s) => s.toast);
  useEffect(
    function hideLater() {
      if (!toast) return;
      const timer = setTimeout(() => setState({ toast: null }), 1600 + toast.text.length * 28);
      return () => clearTimeout(timer);
    },
    [toast],
  );
  return (
    <div className="toast-region" role="status">
      {toast && (
        <div key={toast.id} className="toast">
          {toast.text}
        </div>
      )}
    </div>
  );
}
