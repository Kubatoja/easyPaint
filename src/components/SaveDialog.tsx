import { useState, type FormEvent } from 'react';
import { defaultFileName, downloadAs } from '../store/actions';
import { setState, useEditor } from '../store/editor';

/** Asks for a file name in browsers without the system "Save as" window. */
export function SaveDialog() {
  const isOpen = useEditor((s) => s.popover === 'saveAs');
  return isOpen && <Dialog />;
}

function close() {
  setState({ popover: null });
}

function Dialog() {
  const [name, setName] = useState(defaultFileName);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void downloadAs(name);
  }

  return (
    <div className="sheet-layer" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <form className="sheet save-dialog" role="dialog" aria-label="Save as" data-popover onSubmit={handleSubmit}>
        <label className="field">
          <span>Save as</span>
          <input
            value={name}
            autoFocus
            spellCheck={false}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && close()}
          />
          <span>.png</span>
        </label>
        <p>The browser puts the file where it keeps your downloads.</p>
        <footer>
          <button type="button" className="text-button" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="copy-button">
            Save
          </button>
        </footer>
      </form>
    </div>
  );
}
