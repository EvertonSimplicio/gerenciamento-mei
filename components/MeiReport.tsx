
import React, { useState, useMemo, useEffect } from 'react';
import { Transaction, TransactionType, User } from '../types';

interface MeiReportProps {
  user: User;
  transactions: Transaction[];
  categories: { INCOME: string[], EXPENSE: string[] };
}

const MeiReport: React.FC<MeiReportProps> = ({ transactions, categories, user: savedUser }) => {
  const defaultPeriod = useMemo(() => {
    if (transactions.length === 0) {
      const now = new Date();
      return { month: now.getMonth(), year: now.getFullYear() };
    }

    const validDates = transactions
      .map(t => new Date(t.date+'T12:00:00'))
      .filter(d => !Number.isNaN(d.getTime()));

    if (validDates.length === 0) {
      const now = new Date();
      return { month: now.getMonth(), year: now.getFullYear() };
    }

    const latest = validDates.sort((a, b) => b.getTime() - a.getTime())[0];
    return { month: latest.getMonth(), year: latest.getFullYear() };
  }, [transactions]);

  const [selectedMonth, setSelectedMonth] = useState(defaultPeriod.month);
  const [selectedYear, setSelectedYear] = useState(defaultPeriod.year);

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    years.add(new Date().getFullYear());
    transactions.forEach(t => {
      const year = new Date(t.date+'T12:00:00').getFullYear();
      if (!Number.isNaN(year)) {
        years.add(year);
      }
    });
    return Array.from(years).sort((a, b) => a - b);
  }, [transactions]);

  const monthsList = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

  const reportData = useMemo(() => {
    const monthTransactions = transactions.filter(t => {
      if (!t.date) return false;
      
      let dateStr = t.date;
      if (dateStr.includes('/') && !dateStr.includes('-')) {
        const parts = dateStr.split('/');
        if (parts.length === 3) {
          dateStr = `${parts[2]}-${parts[1]}-${parts[0]}`;
        }
      }

      const [y, m] = dateStr.split('-');
      const year = parseInt(y, 10);
      const month = parseInt(m, 10) - 1;
      return !Number.isNaN(year) && !Number.isNaN(month) && (selectedMonth === -1 || month === selectedMonth) && year === selectedYear;
    });

    let revendaMercadoriasNoNF = 0;
    let revendaMercadoriasNF = 0;
    let prestacaoServicosNoNF = 0;
    let prestacaoServicosNF = 0;

    monthTransactions.forEach(t => {
      if (t.type !== TransactionType.INCOME) return;

      const catLower = (t.category || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      
      // Palavras-chave para identificar Comércio/Revenda
      const isGoods = ['venda', 'produto', 'mercadoria', 'comercio', 'revenda', 'peca', 'item'].some(key => 
        catLower.includes(key)
      );

      if (isGoods) {
        if (t.hasInvoice) {
          revendaMercadoriasNF += t.amount;
        } else {
          revendaMercadoriasNoNF += t.amount;
        }
      } else {
        // Padrão: Prestação de Serviços (garante que nada seja perdido)
        if (t.hasInvoice) {
          prestacaoServicosNF += t.amount;
        } else {
          prestacaoServicosNoNF += t.amount;
        }
      }
    });

    const industrializacaoNoNF = 0;
    const industrializacaoNF = 0;

    return {
      revendaMercadoriasNoNF,
      revendaMercadoriasNF,
      revendaMercadoriasTotal: revendaMercadoriasNoNF + revendaMercadoriasNF,
      industrializacaoNoNF,
      industrializacaoNF,
      industrializacaoTotal: industrializacaoNoNF + industrializacaoNF,
      prestacaoServicosNoNF,
      prestacaoServicosNF,
      prestacaoServicosTotal: prestacaoServicosNoNF + prestacaoServicosNF,
      total: revendaMercadoriasNoNF + revendaMercadoriasNF + industrializacaoNoNF + industrializacaoNF + prestacaoServicosNoNF + prestacaoServicosNF,
      monthTransactionsCount: monthTransactions.length
    };
  }, [transactions, selectedMonth, selectedYear]);

  const reportHasNoData = reportData.monthTransactionsCount === 0;

  const handlePrint = () => {
    window.print();
  };

  const formatCurrency = (val: number) => {
    return val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const periodLabel = selectedMonth === -1 ? 'Ano completo' : monthsList[selectedMonth];

  return (
    <div className="max-w-4xl mx-auto md:py-4">
      <style>
        {`
          /* Força cor preta na tela */
          .print-area, .print-area * {
            color: #000000 !important;
          }
          
          @media print {
            @page {
              margin: 1cm;
              size: portrait;
            }
            body {
              background: white !important;
            }
            .print-area {
              border: 2px solid #000000 !important;
              box-shadow: none !important;
              margin: 0 !important;
              padding: 0.5cm 1cm !important;
              width: 100% !important;
            }
            .no-print {
              display: none !important;
            }
            * {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color: #000000 !important;
            }
          }
        `}
      </style>
      
      <header className="no-print flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4 md:mb-8 bg-white p-4 md:p-6 rounded-2xl border-2 border-slate-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-black text-black uppercase tracking-tight">{selectedMonth === -1 ? 'Relatório Anual' : 'Relatório Mensal'}</h1>
          <p className="text-slate-500 font-bold text-sm">Confira as receitas da empresa selecionada e imprima o relatório.</p>
        </div>
        
        <div className="flex flex-wrap gap-2">
          <select 
            aria-label="Mês do relatório" value={selectedMonth} 
            onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
            className="bg-slate-50 border-2 border-slate-200 rounded-xl min-h-11 px-4 py-2 text-sm font-black text-black outline-none focus:border-blue-500"
          >
            <option value={-1}>Ano completo</option>
            {monthsList.map((m, i) => <option key={m} value={i}>{m}</option>)}
          </select>
          <select 
            aria-label="Ano do relatório" value={selectedYear} 
            onChange={(e) => {
              const year = parseInt(e.target.value, 10);
              if (!Number.isNaN(year)) {
                setSelectedYear(year);
              }
            }}
            className="bg-slate-50 border-2 border-slate-200 rounded-xl min-h-11 px-4 py-2 text-sm font-black text-black outline-none focus:border-blue-500"
          >
            {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <button 
            onClick={handlePrint}
            className="bg-blue-600 text-white min-h-11 px-6 py-2 rounded-xl hover:bg-blue-700 transition-all font-black flex items-center gap-2 shadow-lg shadow-blue-500/20"
          >
            <i aria-hidden="true" className="fas fa-print"></i>
            <span>IMPRIMIR</span>
          </button>
        </div>
      </header>

      <section aria-label="Resumo mensal no celular" className="report-mobile md:hidden space-y-4 mb-4">
        <div className="bg-blue-700 text-white rounded-2xl p-5">
          <p className="text-sm font-bold">{periodLabel} / {selectedYear}</p>
          <h2 className="font-bold mt-2">Receita bruta total</h2>
          <p className="text-2xl font-black break-all">R$ {formatCurrency(reportData.total)}</p>
          <p className="text-sm mt-3 break-words">{savedUser.razaoSocial || savedUser.meiName || 'Empresa'}</p>
          <p className="text-sm break-words">CNPJ: {savedUser.cnpj || 'Não informado'}</p>
        </div>
        {reportHasNoData && <p className="bg-yellow-50 border border-yellow-300 rounded-xl p-4">Nenhum lançamento encontrado neste período.</p>}
        {[
          { title: 'Comércio · Revenda de mercadorias', without: reportData.revendaMercadoriasNoNF, withInvoice: reportData.revendaMercadoriasNF, total: reportData.revendaMercadoriasTotal },
          { title: 'Indústria · Produtos industrializados', without: reportData.industrializacaoNoNF, withInvoice: reportData.industrializacaoNF, total: reportData.industrializacaoTotal },
          { title: 'Prestação de serviços', without: reportData.prestacaoServicosNoNF, withInvoice: reportData.prestacaoServicosNF, total: reportData.prestacaoServicosTotal }
        ].map(section => <article key={section.title} className="bg-white border border-slate-200 rounded-2xl p-4">
          <h3 className="font-black mb-4">{section.title}</h3>
          <dl className="space-y-3">
            <div><dt className="text-sm text-slate-600">Sem emissão de documento fiscal</dt><dd className="font-bold break-all">R$ {formatCurrency(section.without)}</dd></div>
            <div><dt className="text-sm text-slate-600">Com emissão de documento fiscal</dt><dd className="font-bold break-all">R$ {formatCurrency(section.withInvoice)}</dd></div>
            <div className="border-t pt-3"><dt className="text-sm">Subtotal</dt><dd className="font-black break-all">R$ {formatCurrency(section.total)}</dd></div>
          </dl>
        </article>)}
        <p className="text-sm text-slate-600">Para o documento completo com campos de assinatura, use Imprimir. A opção de salvar PDF depende do navegador.</p>
      </section>
      <div className="report-document hidden md:block overflow-x-auto pb-4">
        <div className="print-area bg-white border-[2px] border-black p-4 md:p-6 shadow-sm text-black font-sans mx-auto min-w-0">
          <div className="text-center mb-4 border-b-2 border-black pb-3">
            <h2 className="text-xl md:text-2xl font-black uppercase text-black leading-tight">{selectedMonth === -1 ? 'Resumo Anual das Receitas Brutas' : 'Relatório Mensal das Receitas Brutas'}</h2>
          </div>

        <div className="space-y-2 mb-4">
          <div className="flex gap-4 items-end">
            <span className="font-black text-[11px] md:text-sm uppercase whitespace-nowrap">CNPJ:</span>
            <div className="border-b border-black flex-1 font-bold text-[11px] md:text-sm h-5 px-2 italic">
              {savedUser.cnpj || '00.000.000/0001-00'}
            </div>
          </div>
          <div className="flex gap-4 items-end">
            <span className="font-black text-[11px] md:text-sm uppercase whitespace-nowrap">Empreendedor Individual:</span>
            <div className="border-b border-black flex-1 font-bold text-[11px] md:text-sm h-5 px-2 italic uppercase">
              {savedUser.razaoSocial || savedUser.meiName || '____________________________________________________'}
            </div>
          </div>
          <div className="flex gap-4 items-end">
            <span className="font-black text-[11px] md:text-sm uppercase whitespace-nowrap">Período de Referência:</span>
            <div className="border-b border-black flex-1 font-bold text-[11px] md:text-sm h-5 px-2 italic uppercase">
              {periodLabel} / {selectedYear}
            </div>
          </div>
        </div>

        {reportHasNoData && (
          <div className="mb-6 p-6 bg-yellow-50 border border-yellow-300 rounded-2xl text-yellow-900 font-black text-sm">
            Nenhum lançamento de receita foi encontrado para o período selecionado. Verifique o mês e o ano acima.
          </div>
        )}

        <table className="w-full border-collapse border-2 border-black mb-4">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-black p-2 text-[10px] md:text-[11px] font-black uppercase text-left w-3/4">Receita Bruta - Discriminação</th>
              <th className="border border-black p-2 text-[10px] md:text-[11px] font-black uppercase text-center">Valor (R$)</th>
            </tr>
          </thead>
          <tbody className="text-[10px] md:text-[12px]">
            <tr>
              <td className="border border-black p-1.5 font-black bg-slate-50">I - REVENDA DE MERCADORIAS (COMÉRCIO)</td>
              <td className="border border-black p-1.5"></td>
            </tr>
            <tr>
              <td className="border border-black p-1.5 pl-6">1. Revenda de mercadorias com dispensa de emissão de documento fiscal</td>
              <td className="border border-black p-1.5 text-right font-bold">R$ {formatCurrency(reportData.revendaMercadoriasNoNF)}</td>
            </tr>
            <tr>
              <td className="border border-black p-1.5 pl-6">2. Revenda de mercadorias com emissão de documento fiscal</td>
              <td className="border border-black p-1.5 text-right font-bold">R$ {formatCurrency(reportData.revendaMercadoriasNF)}</td>
            </tr>
            <tr className="bg-slate-50">
              <td className="border border-black p-1.5 font-black text-right uppercase">3. Total das Receitas de Revenda de Mercadorias (1 + 2)</td>
              <td className="border border-black p-1.5 text-right font-black">R$ {formatCurrency(reportData.revendaMercadoriasTotal)}</td>
            </tr>

            <tr>
              <td className="border border-black p-1.5 font-black bg-slate-50">II - VENDA DE PRODUTOS INDUSTRIALIZADOS (INDÚSTRIA)</td>
              <td className="border border-black p-1.5"></td>
            </tr>
            <tr>
              <td className="border border-black p-1.5 pl-6">4. Venda de produtos industrializados com dispensa de emissão de documento fiscal</td>
              <td className="border border-black p-1.5 text-right font-bold">R$ {formatCurrency(reportData.industrializacaoNoNF)}</td>
            </tr>
            <tr>
              <td className="border border-black p-1.5 pl-6">5. Venda de produtos industrializados com emissão de documento fiscal</td>
              <td className="border border-black p-1.5 text-right font-bold">R$ {formatCurrency(reportData.industrializacaoNF)}</td>
            </tr>
            <tr className="bg-slate-50">
              <td className="border border-black p-1.5 font-black text-right uppercase">6. Total das Receitas de Venda de Produtos Industrializados (4 + 5)</td>
              <td className="border border-black p-1.5 text-right font-black">R$ {formatCurrency(reportData.industrializacaoTotal)}</td>
            </tr>

            <tr>
              <td className="border border-black p-1.5 font-black bg-slate-50">III - PRESTAÇÃO DE SERVIÇOS</td>
              <td className="border border-black p-1.5"></td>
            </tr>
            <tr>
              <td className="border border-black p-1.5 pl-6">7. Receita com prestação de serviços com dispensa de emissão de documento fiscal</td>
              <td className="border border-black p-1.5 text-right font-bold">R$ {formatCurrency(reportData.prestacaoServicosNoNF)}</td>
            </tr>
            <tr>
              <td className="border border-black p-1.5 pl-6">8. Receita com prestação de serviços com emissão de documento fiscal</td>
              <td className="border border-black p-1.5 text-right font-bold">R$ {formatCurrency(reportData.prestacaoServicosNF)}</td>
            </tr>
            <tr className="bg-slate-50">
              <td className="border border-black p-1.5 font-black text-right uppercase">9. Total das Receitas com Prestação de Serviços (7 + 8)</td>
              <td className="border border-black p-1.5 text-right font-black">R$ {formatCurrency(reportData.prestacaoServicosTotal)}</td>
            </tr>

            <tr className="bg-slate-200">
              <td className="border border-black p-2 text-[11px] md:text-[13px] font-black text-right uppercase">Total Geral das Receitas Brutas no Período (3 + 6 + 9)</td>
              <td className="border border-black p-2 text-right text-[11px] md:text-[13px] font-black">R$ {formatCurrency(reportData.total)}</td>
            </tr>
          </tbody>
        </table>

        <div className="grid grid-cols-2 gap-12 mt-6 items-end">
          <div className="space-y-1">
            <span className="text-[10px] font-black uppercase">Local e Data:</span>
            <div className="border-b border-black h-6 flex items-end text-[10px] md:text-xs font-bold px-2 italic">
              __________________________, ____ de ________________ de {selectedYear}
            </div>
          </div>
          <div className="flex flex-col items-center">
            <div className="w-full border-b border-black mb-1"></div>
            <span className="text-[9px] md:text-[10px] font-black uppercase text-center">Assinatura do Empresário</span>
          </div>
        </div>

        {/* Rodapé atualizado conforme a imagem do usuário */}
        <div className="mt-6 p-3 md:p-4 border-2 border-black bg-slate-50 text-[10px] md:text-[11px] leading-snug text-left space-y-1.5">
          <p className="font-black uppercase tracking-tight">ENCONTRAM-SE ANEXADOS A ESTE RELATÓRIO:</p>
          <div className="pl-2 space-y-1 font-medium">
            <p>- Os documentos fiscais comprobatórios das entradas de mercadorias e serviços tomados referentes ao período;</p>
            <p>- As notas fiscais relativas às operações ou prestações realizadas eventualmente emitidas.</p>
          </div>
        </div>
      </div>
    </div>
  </div>
  );
};

export default MeiReport;
