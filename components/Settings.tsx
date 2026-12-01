import ChangePassword from './ChangePassword';

import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { User, TransactionType, Transaction, Account } from '../types';

interface SettingsProps {
  user: User;
  onUpdate: (user: User) => void;
  categories: { INCOME: string[], EXPENSE: string[] };
  setCategories: React.Dispatch<React.SetStateAction<{ INCOME: string[], EXPENSE: string[] }>>;
  transactions: Transaction[];
  accounts: Account[];
  onImportTransactions: (txs: Omit<Transaction, 'id' | 'userId'>[], progress?: (processed: number, total: number) => void) => Promise<void>;
  onResetData: () => Promise<void>;
}

const Settings: React.FC<SettingsProps> = ({ user, onUpdate, categories, setCategories, transactions, accounts, onImportTransactions, onResetData }) => {
  const [formData, setFormData] = useState<User>({ ...user });
  const [showToast, setShowToast] = useState(false);
  const [loading, setLoading] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [importTotal, setImportTotal] = useState(0);
  const [importProgress, setImportProgress] = useState(0);
  const [importStatus, setImportStatus] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryType, setCategoryType] = useState<TransactionType>(TransactionType.INCOME);

  // Sincronizar formData se o user mudar externamente
  React.useEffect(() => {
    setFormData({ ...user });
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      // Garantir que as categorias atuais sejam incluídas no save
      const dataToSave = { 
        ...formData, 
        categories: categories 
      };
      await onUpdate(dataToSave);
      setShowToast(true);
      setTimeout(() => setShowToast(false), 3000);
    } catch (error) {
      console.error("Erro ao salvar:", error);
      alert(error instanceof Error ? error.message : "Erro ao salvar as configurações.");
    } finally {
      setLoading(false);
    }
  };

  const addCategory = () => {
    if (!newCategoryName.trim()) return;
    const typeKey = categoryType === TransactionType.INCOME ? 'INCOME' : 'EXPENSE';
    if (categories[typeKey].includes(newCategoryName.trim())) return;

    setCategories(prev => ({
      ...prev,
      [typeKey]: [...prev[typeKey], newCategoryName.trim()]
    }));
    setNewCategoryName('');
  };

  const removeCategory = (type: TransactionType, cat: string) => {
    const typeKey = type === TransactionType.INCOME ? 'INCOME' : 'EXPENSE';
    setCategories(prev => ({
      ...prev,
      [typeKey]: prev[typeKey].filter(c => c !== cat)
    }));
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExport = async () => {
    const XLSX = (window as any).XLSX;
    const JSZip = (window as any).JSZip;
    if (!XLSX) {
      alert("Biblioteca Excel não foi carregada. Verifique sua conexão com a internet.");
      return;
    }
    if (!JSZip) {
      alert("Biblioteca JSZip não foi carregada. Verifique sua conexão com a internet.");
      return;
    }

    const headers = ['Data', 'Descrição', 'Valor', 'Tipo', 'Categoria', 'Conta', 'Nota Fiscal'];

    const rows = transactions.map(tx => {
      const accName = accounts.find(a => a.id === tx.accountId)?.name || 'Desconhecida';
      const hasNf = tx.hasInvoice ? 'Sim' : 'Não';
      const typeTranslated = tx.type === TransactionType.INCOME ? 'Entrada' : 'Saída';
      return [
        tx.date,
        tx.description,
        tx.amount,
        typeTranslated,
        tx.category,
        accName,
        hasNf
      ];
    });

    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);

    // Ajustar largura das colunas com base no conteúdo
    const maxLens = headers.map((h, i) => {
      let max = h.length;
      rows.forEach(r => {
        const valStr = String(r[i] || '');
        if (valStr.length > max) max = valStr.length;
      });
      return { wch: max + 3 };
    });
    ws['!cols'] = maxLens;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Lançamentos');

    // Gerar o arquivo como buffer (array)
    const xlsxBuffer: ArrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });

    // Usar JSZip para injetar validação de dados (dropdowns) no XML do arquivo
    const zip = await JSZip.loadAsync(xlsxBuffer);
    const sheetXmlFile = zip.file('xl/worksheets/sheet1.xml');
    if (!sheetXmlFile) {
      // Fallback: salvar sem dropdowns
      const blob = new Blob([xlsxBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `lancamentos_${user.cnpj || user.companyId || 'mei'}_${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    let sheetXml: string = await sheetXmlFile.async('text');

    // Construir listas de categorias para o dropdown
    const allCategories = [...categories.INCOME, ...categories.EXPENSE];
    // Limitar a 255 caracteres (limite do Excel para fórmulas de validação inline)
    const categoryList = allCategories.join(',').substring(0, 255);
    const typeList = 'Entrada,Saída';
    const nfList = 'Sim,Não';
    const dataRows = rows.length > 0 ? rows.length + 1 : 1000;
    const sqrefEnd = Math.max(dataRows + 100, 1000);

    // XML de validação de dados
    const dataValidationsXml = `<dataValidations count="3">` +
      `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="D2:D${sqrefEnd}">` +
        `<formula1>"${typeList}"</formula1>` +
      `</dataValidation>` +
      `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="E2:E${sqrefEnd}">` +
        `<formula1>"${categoryList}"</formula1>` +
      `</dataValidation>` +
      `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="G2:G${sqrefEnd}">` +
        `<formula1>"${nfList}"</formula1>` +
      `</dataValidation>` +
    `</dataValidations>`;

    // Injetar o XML de validação antes da tag </worksheet>
    if (sheetXml.includes('<dataValidations')) {
      // Substituir se já existir (não deve ocorrer com SheetJS free, mas por segurança)
      sheetXml = sheetXml.replace(/<dataValidations[\s\S]*?<\/dataValidations>/, dataValidationsXml);
    } else {
      sheetXml = sheetXml.replace('</worksheet>', `${dataValidationsXml}</worksheet>`);
    }

    zip.file('xl/worksheets/sheet1.xml', sheetXml);

    // Gerar o arquivo final modificado
    const patchedBuffer = await zip.generateAsync({ type: 'arraybuffer' });
    const blob = new Blob([patchedBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lancamentos_${user.cnpj || user.companyId || 'mei'}_${new Date().toISOString().split('T')[0]}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const XLSX = (window as any).XLSX;
    if (!XLSX) {
      alert("Biblioteca Excel não foi carregada. Verifique sua conexão com a internet.");
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = new Uint8Array(event.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        if (!worksheet) {
          alert("Nenhuma planilha encontrada no arquivo.");
          return;
        }

        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
        if (rows.length <= 1) {
          alert("O arquivo está vazio ou não possui lançamentos.");
          return;
        }

        const parsedTxs: Omit<Transaction, 'id' | 'userId'>[] = [];
        const defaultAccount = accounts[0];

        if (!defaultAccount) {
          alert("Você precisa ter pelo menos uma conta cadastrada para importar lançamentos.");
          return;
        }

        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length < 3) continue;

          const dateRaw = row[0];
          const descriptionRaw = row[1];
          const amountRaw = row[2];
          const typeRaw = row[3];
          const categoryRaw = row[4];
          const accountNameRaw = row[5];
          const hasNfRaw = row[6];

          if (!dateRaw || !descriptionRaw || amountRaw === undefined) continue;

          // Normalizar data
          let date = '';
          if (dateRaw instanceof Date) {
            const d = dateRaw;
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            date = `${year}-${month}-${day}`;
          } else if (typeof dateRaw === 'number') {
            const excelEpoch = new Date(Date.UTC(1899, 11, 30));
            const dateObj = new Date(excelEpoch.getTime() + dateRaw * 24 * 60 * 60 * 1000);
            date = dateObj.toISOString().split('T')[0];
          } else {
            date = String(dateRaw).trim();
            if (date.includes('/')) {
              const parts = date.split('/');
              if (parts.length === 3) {
                const day = parts[0].padStart(2, '0');
                const month = parts[1].padStart(2, '0');
                const year = parts[2];
                date = `${year}-${month}-${day}`;
              }
            }
          }

          const description = String(descriptionRaw).trim();

          // Normalizar valor
          let amount: number;
          if (typeof amountRaw === 'number') {
            amount = amountRaw;
          } else {
            let amountStr = String(amountRaw).replace(/[^\d.,-]/g, '').replace(',', '.');
            amount = parseFloat(amountStr);
          }

          if (isNaN(amount)) continue;

          const typeStr = String(typeRaw || '').toUpperCase();
          const category = String(categoryRaw || 'Outros').trim();
          const accountName = String(accountNameRaw || '').trim();
          const hasNfStr = String(hasNfRaw || '').toLowerCase();

          let accId = defaultAccount.id;
          if (accountName) {
            const foundAcc = accounts.find(a => a.name.toLowerCase() === accountName.toLowerCase());
            if (foundAcc) accId = foundAcc.id;
          }

          const typeNormalized = typeStr.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
          const isIncome = typeNormalized === 'INCOME' || typeNormalized === 'ENTRADA';

          parsedTxs.push({
            date,
            description,
            amount,
            type: isIncome ? TransactionType.INCOME : TransactionType.EXPENSE,
            category: category || 'Outros',
            accountId: accId,
            hasInvoice: hasNfStr === 'sim' || hasNfStr === 'true' || hasNfStr === 's' || hasNfStr === 'yes'
          });
        }

        if (parsedTxs.length > 0) {
          setImportLoading(true);
          setImportTotal(parsedTxs.length);
          setImportProgress(0);
          setImportStatus('Preparando importação...');

          try {
            await onImportTransactions(parsedTxs, (processed, total) => {
              setImportProgress(processed);
              setImportStatus(`Importando ${processed} de ${total} lançamentos...`);
            });
          } catch (error: any) {
            console.error('Erro ao importar Excel:', error);
            alert('Houve um erro ao importar o arquivo. Verifique o formato e tente novamente.');
          } finally {
            setImportLoading(false);
            setImportStatus('Importação concluída.');
            setTimeout(() => setImportStatus(''), 3000);
          }
        } else {
          alert("Nenhum lançamento válido encontrado para importar. Verifique o formato do arquivo Excel.");
        }
      } catch (err: any) {
        console.error('Erro ao ler arquivo Excel:', err);
        alert('Erro ao processar o arquivo Excel. Certifique-se de que é um arquivo .xlsx ou .xls válido.');
      }

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };
  return (
    <div className="settings-page max-w-4xl mx-auto space-y-10 pb-12">
      <header>
        <h1 className="text-3xl font-black text-black uppercase tracking-tighter">Configurações do Sistema</h1>
        <p className="text-black font-bold">Personalize os dados da sua empresa e categorias de fluxo.</p>
      </header>

      {/* Dados da Empresa */}
      <section className="bg-white rounded-3xl shadow-sm border-2 border-black overflow-hidden">
        <div className="bg-slate-900 text-white px-8 py-4 flex items-center gap-3">
          <i aria-hidden="true" className="fas fa-building"></i>
          <h2 className="font-black uppercase text-sm tracking-widest">Dados da Empresa</h2>
        </div>
        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1">
              <label className="text-xs font-black text-black uppercase ml-1">Nome Fantasia</label>
              <input 
                type="text" 
                className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-black font-black"
                value={formData.meiName}
                onChange={(e) => setFormData({...formData, meiName: e.target.value})}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-black text-black uppercase ml-1">CNPJ</label>
              <input 
                type="text" 
                placeholder="00.000.000/0001-00"
                className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-black font-black"
                value={formData.cnpj || ''}
                onChange={(e) => setFormData({...formData, cnpj: e.target.value})}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-black text-black uppercase ml-1">Razão Social</label>
            <input 
              type="text" 
              placeholder="Nome Completo do MEI + CPF"
              className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-black font-black"
              value={formData.razaoSocial || ''}
              onChange={(e) => setFormData({...formData, razaoSocial: e.target.value})}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-black text-black uppercase ml-1">Endereço Comercial</label>
            <input 
              type="text" 
              placeholder="Rua, Número, Bairro, Cidade - UF"
              className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-black font-black"
              value={formData.endereco || ''}
              onChange={(e) => setFormData({...formData, endereco: e.target.value})}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-black text-black uppercase ml-1">Limite MEI Anual (R$)</label>
            <input 
              type="number" 
              placeholder="81000"
              className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-black font-black"
              value={formData.meiLimit || ''}
              onChange={(e) => setFormData({...formData, meiLimit: parseFloat(e.target.value) || 0})}
            />
          </div>

          <button 
            type="submit"
            disabled={loading}
            className="w-full py-4 bg-blue-600 text-white rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-blue-700 transition-all shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'SALVANDO...' : 'SALVAR TODAS AS ALTERAÇÕES'}
          </button>
        </form>
      </section>

      {/* Categorias */}
      <section className="bg-white rounded-3xl shadow-sm border-2 border-black overflow-hidden">
        <div className="bg-slate-900 text-white px-8 py-4 flex items-center gap-3">
          <i aria-hidden="true" className="fas fa-tags"></i>
          <h2 className="font-black uppercase text-sm tracking-widest">Categorias de Lançamentos</h2>
        </div>
        
        <div className="p-8">
          <div className="flex flex-col md:flex-row gap-4 mb-8 bg-slate-50 p-6 rounded-2xl border-2 border-slate-200">
            <div className="flex-1 space-y-1">
              <label className="text-xs font-black text-black uppercase">Nome da Categoria</label>
              <input 
                type="text" 
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Ex: Consultoria, Softwares, etc"
                className="w-full px-4 py-3 bg-white border-2 border-slate-200 rounded-xl outline-none text-black font-black"
              />
            </div>
            <div className="w-full md:w-48 space-y-1">
              <label className="text-xs font-black text-black uppercase">Tipo</label>
              <select 
                value={categoryType}
                onChange={(e) => setCategoryType(e.target.value as TransactionType)}
                className="w-full px-4 py-3 bg-white border-2 border-slate-200 rounded-xl outline-none text-black font-black"
              >
                <option value={TransactionType.INCOME}>Entrada</option>
                <option value={TransactionType.EXPENSE}>Saída</option>
              </select>
            </div>
            <button 
              onClick={addCategory}
              className="md:mt-5 bg-black text-white px-8 py-3 rounded-xl font-black uppercase text-xs hover:bg-slate-800 transition-all shadow-md"
            >
              Adicionar
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Coluna Entradas */}
            <div className="space-y-4">
              <h3 className="text-sm font-black text-emerald-700 uppercase tracking-widest flex items-center gap-2">
                <i aria-hidden="true" className="fas fa-arrow-up"></i> Categorias de Entrada
              </h3>
              <div className="flex flex-wrap gap-2">
                {categories.INCOME.map(cat => (
                  <div key={cat} className="max-w-full break-words group bg-emerald-50 border-2 border-emerald-200 px-4 py-2 rounded-xl flex items-center gap-3">
                    <span className="text-sm font-black text-emerald-900">{cat}</span>
                    <button 
                      onClick={() => removeCategory(TransactionType.INCOME, cat)}
                      aria-label={`Excluir categoria ${cat}`} className="icon-button text-emerald-700 hover:text-rose-600 transition-colors"
                    >
                      <i aria-hidden="true" className="fas fa-times-circle"></i>
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Coluna Saídas */}
            <div className="space-y-4">
              <h3 className="text-sm font-black text-rose-700 uppercase tracking-widest flex items-center gap-2">
                <i aria-hidden="true" className="fas fa-arrow-down"></i> Categorias de Saída
              </h3>
              <div className="flex flex-wrap gap-2">
                {categories.EXPENSE.map(cat => (
                  <div key={cat} className="max-w-full break-words group bg-rose-50 border-2 border-rose-200 px-4 py-2 rounded-xl flex items-center gap-3">
                    <span className="text-sm font-black text-rose-900">{cat}</span>
                    <button 
                      onClick={() => removeCategory(TransactionType.EXPENSE, cat)}
                      aria-label={`Excluir categoria ${cat}`} className="icon-button text-rose-700 hover:text-rose-600 transition-colors"
                    >
                      <i aria-hidden="true" className="fas fa-times-circle"></i>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Gerenciamento de Dados */}
      <section className="bg-white rounded-3xl shadow-sm border-2 border-black overflow-hidden">
        <div className="bg-slate-900 text-white px-8 py-4 flex items-center gap-3">
          <i aria-hidden="true" className="fas fa-database"></i>
          <h2 className="font-black uppercase text-sm tracking-widest">Gerenciamento de Dados</h2>
        </div>
        <div className="p-8 space-y-6">
          <p className="text-black font-bold">Exporte ou importe os lançamentos somente da empresa selecionada. O backup completo do banco inclui todas as empresas.</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button 
              onClick={handleExport}
              className="py-4 bg-blue-600 text-white rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-blue-700 transition-all shadow-xl flex items-center justify-center gap-2"
            >
              <i aria-hidden="true" className="fas fa-file-excel"></i> Exportar Excel
            </button>
            
            <button 
              onClick={() => fileInputRef.current?.click()}
              disabled={importLoading || resetLoading}
              className="py-4 bg-emerald-600 text-white rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-emerald-700 transition-all shadow-xl flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <i aria-hidden="true" className={`fas ${importLoading ? 'fa-spinner fa-spin' : 'fa-file-excel'}`}></i> {importLoading ? 'Importando...' : 'Importar Excel'}
            </button>
            
            <button 
              onClick={async () => {
                const confirmed = window.confirm('Tem certeza que deseja zerar todos os lançamentos e contas da empresa selecionada? Esta ação não pode ser desfeita.');
                if (!confirmed) return;
                setResetLoading(true);
                try {
                  await onResetData();
                } finally {
                  setResetLoading(false);
                }
              }}
              disabled={importLoading || resetLoading}
              className="py-4 bg-rose-600 text-white rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-rose-700 transition-all shadow-xl flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <i aria-hidden="true" className={`fas ${resetLoading ? 'fa-spinner fa-spin' : 'fa-trash-alt'}`}></i> {resetLoading ? 'Zerando...' : 'Zerar dados'}
            </button>
            <input 
              type="file" 
              accept=".xlsx, .xls" 
              ref={fileInputRef} 
              onChange={handleImport} 
              className="hidden" 
            />
          </div>

          {importLoading && (
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-black uppercase text-slate-700">
                <span>{importStatus}</span>
                <span>{importTotal ? `${Math.round((importProgress / importTotal) * 100)}%` : '0%'}</span>
              </div>
              <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-300"
                  style={{ width: `${importTotal ? (importProgress / importTotal) * 100 : 0}%` }}
                ></div>
              </div>
            </div>
          )}
        </div>
      </section>

      <ChangePassword />

      {/* Portal para o Botão de Salvar no Topo */}
      {document.getElementById('navbar-extra-action') && createPortal(
        <button 
          onClick={handleSubmit}
          disabled={loading}
          aria-label="Salvar configurações" className="icon-button ml-1 bg-blue-600 text-white p-2.5 px-4 rounded-xl font-black uppercase tracking-widest text-[10px] hover:bg-blue-700 transition-all shadow-lg flex items-center gap-2 disabled:opacity-50"
        >
          <i aria-hidden="true" className={`fas ${loading ? 'fa-spinner fa-spin' : 'fa-save'}`}></i>
          <span className="hidden xs:inline">{loading ? '...' : 'SALVAR'}</span>
        </button>,
        document.getElementById('navbar-extra-action')!
      )}

      {showToast && (
        <div className="w-[calc(100%-2rem)] max-w-sm text-center fixed bottom-24 left-1/2 -translate-x-1/2 bg-emerald-600 text-white px-6 py-3 rounded-2xl font-black shadow-2xl animate-in fade-in slide-in-from-bottom-4 z-50">
          <i aria-hidden="true" className="fas fa-check-circle mr-2"></i> DADOS SALVOS COM SUCESSO!
        </div>
      )}
    </div>
  );
};

export default Settings;
