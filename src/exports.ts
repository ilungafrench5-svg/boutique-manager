import jsPDF from 'jspdf';
import * as XLSX from 'xlsx';

// ─── EXPORT EXCEL ──────────────────────────────────────────────────

export function exportToExcel(data: any[], filename: string, columns?: { key: string, label: string }[]) {
  const ws = XLSX.utils.json_to_sheet(data);
  
  // Renommer les colonnes si spécifiées
  if (columns) {
    const headers = columns.map(c => c.label);
    XLSX.utils.sheet_add_aoa(ws, [headers], { origin: 'A1' });
  }
  
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Données');
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

// ─── EXPORT PDF ────────────────────────────────────────────────────

export function exportToPDF(title: string, data: any[], columns: { key: string, label: string }[]) {
  const doc = new jsPDF();
  
  // Titre
  doc.setFontSize(18);
  doc.text(title, 14, 22);
  
  // Date
  doc.setFontSize(10);
  doc.text(`Généré le: ${new Date().toLocaleDateString('fr-FR')}`, 14, 30);
  
  // En-têtes
  let y = 40;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  
  const colWidth = 180 / columns.length;
  columns.forEach((col, i) => {
    doc.text(col.label, 14 + i * colWidth, y);
  });
  
  // Ligne
  y += 2;
  doc.line(14, y, 196, y);
  y += 6;
  
  // Données
  doc.setFont('helvetica', 'normal');
  data.forEach((row) => {
    if (y > 280) {
      doc.addPage();
      y = 20;
    }
    
    columns.forEach((col, i) => {
      const value = String(row[col.key] ?? '—');
      doc.text(value.substring(0, 20), 14 + i * colWidth, y);
    });
    
    y += 6;
  });
  
  // Footer
  doc.setFontSize(8);
  doc.text('Boutique Manager POS', 14, 290);
  
  doc.save(`${title.replace(/\s+/g, '_')}.pdf`);
}

// ─── RAPPORT VENTES ────────────────────────────────────────────────

export function exportSalesPDF(sales: any[]) {
  const data = sales.map(s => ({
    id: `#${s.id.slice(0, 8)}`,
    date: new Date(s.timestamp * 1000).toLocaleDateString('fr-FR'),
    total: `${s.total.toFixed(0)} CDF`,
    paiement: s.paymentMethod,
    statut: s.status,
  }));
  
  exportToPDF('Rapport des Ventes', data, [
    { key: 'id', label: 'ID' },
    { key: 'date', label: 'Date' },
    { key: 'total', label: 'Total' },
    { key: 'paiement', label: 'Paiement' },
    { key: 'statut', label: 'Statut' },
  ]);
}

export function exportSalesExcel(sales: any[]) {
  const data = sales.map(s => ({
    'ID': `#${s.id.slice(0, 8)}`,
    'Date': new Date(s.timestamp * 1000).toLocaleDateString('fr-FR'),
    'Total (CDF)': s.total,
    'Paiement': s.paymentMethod,
    'Statut': s.status,
  }));
  
  exportToExcel(data, 'rapport_ventes');
}

// ─── RAPPORT INVENTAIRE ────────────────────────────────────────────

export function exportInventoryPDF(products: any[]) {
  const data = products.map(p => ({
    sku: p.sku,
    name: p.name,
    category: p.category,
    price: `${p.price.toFixed(0)} CDF`,
    stock: `${p.stock} ${p.unit}`,
    status: p.stock <= 0 ? 'Rupture' : p.stock <= p.minStock ? 'Alerte' : 'OK',
  }));
  
  exportToPDF('Inventaire', data, [
    { key: 'sku', label: 'SKU' },
    { key: 'name', label: 'Produit' },
    { key: 'category', label: 'Catégorie' },
    { key: 'price', label: 'Prix' },
    { key: 'stock', label: 'Stock' },
    { key: 'status', label: 'Statut' },
  ]);
}

export function exportInventoryExcel(products: any[]) {
  const data = products.map(p => ({
    'SKU': p.sku,
    'Produit': p.name,
    'Catégorie': p.category,
    'Prix (CDF)': p.price,
    'Coût (CDF)': p.costPrice,
    'Stock': p.stock,
    'Unité': p.unit,
    'Stock Min': p.minStock,
    'Statut': p.stock <= 0 ? 'Rupture' : p.stock <= p.minStock ? 'Alerte' : 'OK',
  }));
  
  exportToExcel(data, 'inventaire');
}

// ─── RAPPORT DÉPENSES ──────────────────────────────────────────────

export function exportExpensesPDF(expenses: any[]) {
  const data = expenses.map(e => ({
    category: e.category,
    description: e.description || '—',
    amount: `${e.amount.toFixed(0)} CDF`,
    date: new Date(e.date * 1000).toLocaleDateString('fr-FR'),
  }));
  
  exportToPDF('Rapport des Dépenses', data, [
    { key: 'category', label: 'Catégorie' },
    { key: 'description', label: 'Description' },
    { key: 'amount', label: 'Montant' },
    { key: 'date', label: 'Date' },
  ]);
}

export function exportExpensesExcel(expenses: any[]) {
  const data = expenses.map(e => ({
    'Catégorie': e.category,
    'Description': e.description || '—',
    'Montant (CDF)': e.amount,
    'Date': new Date(e.date * 1000).toLocaleDateString('fr-FR'),
  }));
  
  exportToExcel(data, 'depenses');
}
