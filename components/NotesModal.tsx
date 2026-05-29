
import React, { useState, useEffect } from 'react';

interface NotesModalProps {
  onClose: () => void;
  notes: string;
  onSave: (notes: string) => Promise<void>;
}

const NotesModal: React.FC<NotesModalProps> = ({ onClose, notes, onSave }) => {
  const [content, setContent] = useState(notes);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setContent(notes);
  }, [notes]);

  const handleSave = async () => {
    setSaving(true);
    await onSave(content);
    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-slate-200">
          <h2 className="text-xl font-black text-black flex items-center gap-2">
            <i className="fas fa-sticky-note text-blue-600"></i>
            Anotações
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        <div className="p-6 flex-grow overflow-y-auto">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Digite suas anotações aqui..."
            className="w-full h-64 p-4 border-2 border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none resize-none text-black font-medium"
          />
        </div>

        <div className="p-6 border-t border-slate-200 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-100 text-slate-700 font-bold rounded-xl hover:bg-slate-200 transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2.5 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors shadow-lg shadow-blue-500/20 disabled:opacity-50"
          >
            {saving ? (
              <><i className="fas fa-spinner fa-spin mr-2"></i>Salvando...</>
            ) : (
              <><i className="fas fa-save mr-2"></i>Salvar</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default NotesModal;
