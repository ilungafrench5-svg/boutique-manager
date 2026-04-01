import React, { useState, useEffect, useMemo } from 'react';
import { 
  LayoutDashboard, 
  ShoppingCart, 
  Package, 
  Settings, 
  Search, 
  Plus, 
  Minus, 
  Trash2, 
  Wifi, 
  WifiOff, 
  CheckCircle2, 
  AlertCircle,
  History,
  TrendingUp,
  PackageX,
  CreditCard,
  Banknote,
  Smartphone,
  LogOut,
  RefreshCw,
  Printer,
  Users,
  Store,
  ShieldCheck,
  UserPlus,
  Receipt,
  Globe,
  Camera
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer
} from 'recharts';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { Product, Sale } from './db/db';
import * as api from './api';
import { exportSalesPDF, exportSalesExcel, exportInventoryPDF, exportInventoryExcel, exportExpensesPDF, exportExpensesExcel } from './exports';
import BarcodeScanner from './BarcodeScanner';

export default function App() {
  const [user, setUser] = useState<{email: string, role: string, name?: string} | null>(() => {
    return api.getCurrentUser();
  });
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showRegister, setShowRegister] = useState(false);
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regBusiness, setRegBusiness] = useState('');

  const [activeTab, setActiveTab] = useState<'pos' | 'dashboard' | 'inventory' | 'sales' | 'customers' | 'expenses' | 'online' | 'settings'>('pos');
  const [online, setOnline] = useState(navigator.onLine);
  const [cart, setCart] = useState<{product: Product, qty: number}[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [syncStatus, setSyncStatus] = useState<'synced' | 'syncing' | 'error'>('synced');

  const [shops, setShops] = useState<{id: string, name: string}[]>([]);
  const [currentShopId, setCurrentShopId] = useState('');

  // Permissions : admin a tout, vendeur selon config
  const allPermissions = {
    canSell: true,
    canViewInventory: true,
    canEditInventory: true,
    canDeleteProducts: true,
    canViewSales: true,
    canDeleteSales: true,
    canViewDashboard: true,
    canExport: true,
    canApplyDiscount: true,
    canViewCostPrice: true,
  };
  const sellerPermissions = (() => {
    const saved = localStorage.getItem('pos_permissions');
    return saved ? JSON.parse(saved) : allPermissions;
  })();
  const permissions = user?.role === 'admin' ? allPermissions : sellerPermissions;

  useEffect(() => {
    if (user) {
      api.getShops().then(s => {
        setShops(s);
        if (s.length > 0 && !currentShopId) setCurrentShopId(s[0].id);
      });
    }
  }, [user]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      const data = await api.login(loginEmail, loginPassword);
      setUser(data.user);
    } catch (err: any) {
      setLoginError(err.message || 'Erreur de connexion');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      const data = await api.register(regBusiness, regName, regEmail, regPassword);
      setUser(data.user);
    } catch (err: any) {
      setLoginError(err.message || 'Erreur d\'inscription');
    }
  };

  // Load Data from API
  useEffect(() => {
    if (!user) return;
    refreshData();

    window.addEventListener('online', () => setOnline(true));
    window.addEventListener('offline', () => setOnline(false));
    return () => {
      window.removeEventListener('online', () => setOnline(true));
      window.removeEventListener('offline', () => setOnline(false));
    };
  }, [user, currentShopId]);

  const refreshData = async () => {
    if (!currentShopId) return;
    try {
      const p = await api.getProducts(currentShopId);
      const s = await api.getSales(currentShopId, 100);
      setProducts(p);
      setSales(s);
    } catch (err) {
      console.error('Erreur chargement:', err);
    }
  };

  // --- POS LOGIC ---
  const addToCart = (product: Product) => {
    if (product.stock <= 0) return alert('Stock insuffisant !');
    setCart(prev => {
      const existing = prev.find(i => i.product.id === product.id);
      if (existing) {
        return prev.map(i => i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i);
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const removeFromCart = (id: string) => setCart(prev => prev.filter(i => i.product.id !== id));
  
  const updateQty = (id: string, delta: number) => {
    setCart(prev => prev.map(i => {
      if (i.product.id === id) {
        const newQty = Math.max(1, i.qty + delta);
        if (newQty > i.product.stock && delta > 0) return i;
        return { ...i, qty: newQty };
      }
      return i;
    }));
  };

  const totalCart = cart.reduce((acc, i) => acc + (i.product.price * i.qty), 0);

  const processSale = async (paymentMethod: Sale['paymentMethod']) => {
    if (cart.length === 0 || !user) return;

    // Pour Mobile Money, demander le numéro
    if (paymentMethod === 'mobile_money') {
      const phone = prompt('Numéro Mobile Money du client:');
      if (!phone) return;
      
      try {
        await api.initiatePayment({ amount: totalCart, phone, provider: 'mpesa', description: `Vente - ${cart.length} articles` });
        alert(`Paiement Mobile Money initié!\nMontant: ${totalCart.toFixed(0)} CDF\nNuméro: ${phone}\n\nLe client recevra une notification.`);
      } catch (err: any) {
        alert('Erreur paiement: ' + err.message);
        return;
      }
    }

    setSyncStatus('syncing');
    
    try {
      const saleItems = cart.map(i => ({
        productId: i.product.id,
        qty: i.qty,
        price: i.product.price,
        tax: i.product.taxRate * (i.product.price * i.qty)
      }));

      await api.createSale({
        items: saleItems,
        total: totalCart,
        paymentMethod,
        shopId: currentShopId
      });

      setCart([]);
      await refreshData();
      setSyncStatus('synced');
      
      alert(`Vente réussie ! Total: ${totalCart.toFixed(2)} CDF`);
      
    } catch (err) {
      console.error(err);
      setSyncStatus('error');
      alert('Erreur lors de la validation');
    }
  };

  // --- FILTERS ---
  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    p.sku.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // --- VIEWS ---
  const renderSidebar = () => (
    <>
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex w-20 lg:w-64 bg-slate-900 text-white flex-col transition-all duration-300 h-full shrink-0">
        <div className="p-6 border-b border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center">
            <ShoppingCart className="w-6 h-6" />
          </div>
          <span className="text-xl font-bold hidden lg:block tracking-tight text-indigo-100 uppercase">POS Manager</span>
        </div>
        
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          <NavItem active={activeTab === 'pos'} onClick={() => setActiveTab('pos')} icon={<ShoppingCart />} label="Caisse" />
          <NavItem active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={<LayoutDashboard />} label="Tableau de bord" />
          <NavItem active={activeTab === 'inventory'} onClick={() => setActiveTab('inventory')} icon={<Package />} label="Inventaire" />
          <NavItem active={activeTab === 'sales'} onClick={() => setActiveTab('sales')} icon={<History />} label="Historique" />
          <NavItem active={activeTab === 'customers'} onClick={() => setActiveTab('customers')} icon={<Users />} label="Clients" />
          <NavItem active={activeTab === 'expenses'} onClick={() => setActiveTab('expenses')} icon={<Receipt />} label="Dépenses" />
          <NavItem active={activeTab === 'online'} onClick={() => setActiveTab('online')} icon={<Globe />} label="En ligne" />
          <div className="h-px bg-slate-800 my-4" />
          <NavItem active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} icon={<Settings />} label="Paramètres" />
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-4">
          <button 
            onClick={() => api.logout()}
            className="w-full flex items-center gap-3 p-3 text-slate-400 hover:text-white hover:bg-red-500/10 hover:text-red-400 rounded-lg transition-colors group"
          >
            <LogOut className="w-5 h-5 group-hover:scale-110 transition-transform" />
            <span className="text-sm font-medium hidden lg:block">Déconnexion</span>
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-2 py-1 flex items-center justify-around z-50 shadow-[0_-4px_10px_rgba(0,0,0,0.05)]">
        <MobileNavItem active={activeTab === 'pos'} onClick={() => setActiveTab('pos')} icon={<ShoppingCart size={20} />} label="Caisse" />
        <MobileNavItem active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={<LayoutDashboard size={20} />} label="Stats" />
        <MobileNavItem active={activeTab === 'inventory'} onClick={() => setActiveTab('inventory')} icon={<Package size={20} />} label="Stock" />
        <MobileNavItem active={activeTab === 'sales'} onClick={() => setActiveTab('sales')} icon={<History size={20} />} label="Ventes" />
        <MobileNavItem active={activeTab === 'expenses'} onClick={() => setActiveTab('expenses')} icon={<Receipt size={20} />} label="Dépenses" />
        <MobileNavItem active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} icon={<Settings size={20} />} label="Regl." />
      </nav>
    </>
  );

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
          <div className="p-8">
            <div className="flex justify-center mb-8">
              <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg">
                <ShoppingCart className="text-white w-10 h-10" />
              </div>
            </div>
            <h1 className="text-2xl font-bold text-center text-slate-900 mb-2">POS Manager</h1>
            <p className="text-center text-slate-500 mb-8">Connectez-vous pour continuer</p>
            
            <form onSubmit={handleLogin} className="space-y-6">
              {loginError && (
                <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm flex items-center gap-2">
                  <AlertCircle size={16} />
                  {loginError}
                </div>
              )}
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                <input 
                  type="email" 
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                  placeholder="admin@pos.com"
                  required
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Mot de passe</label>
                <input 
                  type="password" 
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                  placeholder="••••••••"
                  required
                />
              </div>
              
              <button 
                type="submit"
                className="w-full bg-indigo-600 text-white font-bold py-3 rounded-lg hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-200"
              >
                Se connecter
              </button>
            </form>
            
            <div className="mt-4 text-center">
              <button onClick={() => setShowRegister(!showRegister)} className="text-sm text-indigo-600 font-bold hover:underline">
                {showRegister ? '← Se connecter' : 'Créer un compte'}
              </button>
            </div>

            {showRegister && (
              <form onSubmit={handleRegister} className="mt-4 space-y-3 border-t border-slate-200 pt-4">
                <input type="text" value={regBusiness} onChange={e => setRegBusiness(e.target.value)} placeholder="Nom du business *" required className="w-full px-4 py-2 border border-slate-300 rounded-lg text-sm" />
                <input type="text" value={regName} onChange={e => setRegName(e.target.value)} placeholder="Votre nom *" required className="w-full px-4 py-2 border border-slate-300 rounded-lg text-sm" />
                <input type="email" value={regEmail} onChange={e => setRegEmail(e.target.value)} placeholder="Email *" required className="w-full px-4 py-2 border border-slate-300 rounded-lg text-sm" />
                <input type="password" value={regPassword} onChange={e => setRegPassword(e.target.value)} placeholder="Mot de passe *" required className="w-full px-4 py-2 border border-slate-300 rounded-lg text-sm" />
                <button type="submit" className="w-full bg-emerald-600 text-white font-bold py-2 rounded-lg hover:bg-emerald-700 text-sm">Créer mon compte</button>
              </form>
            )}
          </div>
          <div className="bg-slate-50 p-4 text-center border-t border-slate-100">
            <p className="text-xs text-slate-400 uppercase tracking-widest font-semibold">Sécurité POS v1.0</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-slate-50 font-sans text-slate-900 overflow-hidden">
      {renderSidebar()}
      
      <main className="flex-1 flex flex-col min-w-0 relative pb-16 md:pb-0">
        <header className="h-14 md:h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between sticky top-0 z-30 shrink-0">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-semibold text-slate-800 capitalize">
              {activeTab === 'pos' ? 'Caisse Enregistreuse' : activeTab === 'dashboard' ? 'Tableau de bord' : activeTab}
            </h2>
            
            {user.role === 'admin' && (
              <div className="hidden sm:flex items-center gap-2 ml-4 bg-indigo-50 px-3 py-1.5 rounded-xl border border-indigo-100">
                <Store size={14} className="text-indigo-600" />
                <select 
                  value={currentShopId}
                  onChange={(e) => setCurrentShopId(e.target.value)}
                  className="bg-transparent border-none text-xs font-bold text-indigo-900 focus:ring-0 cursor-pointer"
                >
                  {shops.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}
          </div>
          
          <div className="flex items-center gap-6">
            {user.role === 'admin' && (
              <div className="sm:hidden flex items-center bg-indigo-50 px-2 py-1 rounded-lg">
                <select 
                  value={currentShopId}
                  onChange={(e) => setCurrentShopId(e.target.value)}
                  className="bg-transparent border-none text-[10px] font-bold text-indigo-900 focus:ring-0"
                >
                  {shops.map(s => <option key={s.id} value={s.id}>{s.name.slice(0,3)}...</option>)}
                </select>
              </div>
            )}
            <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-full">
              {online ? (
                <>
                  <Wifi className="w-4 h-4 text-emerald-500" />
                  <span className="text-xs font-semibold text-emerald-600">En ligne</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-4 h-4 text-amber-500" />
                  <span className="text-xs font-semibold text-amber-600">Hors ligne</span>
                </>
              )}
            </div>
            
            <div className="flex items-center gap-3">
              {syncStatus === 'syncing' && <RefreshCw className="w-4 h-4 text-indigo-600 animate-spin" />}
              {syncStatus === 'synced' && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
              {syncStatus === 'error' && <AlertCircle className="w-4 h-4 text-red-500" />}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-hidden">
          {activeTab === 'pos' && permissions.canSell && <POSView products={filteredProducts} cart={cart} addToCart={addToCart} removeFromCart={removeFromCart} updateQty={updateQty} total={totalCart} onProcess={processSale} searchQuery={searchQuery} setSearchQuery={setSearchQuery} />}
          {activeTab === 'pos' && !permissions.canSell && <div className="flex-1 flex items-center justify-center text-slate-400 text-lg font-bold">⛔ Accès caisse refusé</div>}
          {activeTab === 'dashboard' && permissions.canViewDashboard && <DashboardView sales={sales.filter(s => s.shopId === currentShopId)} products={products} />}
          {activeTab === 'dashboard' && !permissions.canViewDashboard && <div className="flex-1 flex items-center justify-center text-slate-400 text-lg font-bold">⛔ Accès tableau de bord refusé</div>}
          {activeTab === 'inventory' && permissions.canViewInventory && <InventoryView products={products} refresh={refreshData} canEdit={permissions.canEditInventory} canDelete={permissions.canDeleteProducts} currentShopId={currentShopId} />}
          {activeTab === 'inventory' && !permissions.canViewInventory && <div className="flex-1 flex items-center justify-center text-slate-400 text-lg font-bold">⛔ Accès inventaire refusé</div>}
          {activeTab === 'sales' && permissions.canViewSales && <SalesHistoryView sales={sales.filter(s => s.shopId === currentShopId)} canDelete={permissions.canDeleteSales} />}
          {activeTab === 'sales' && !permissions.canViewSales && <div className="flex-1 flex items-center justify-center text-slate-400 text-lg font-bold">⛔ Accès historique refusé</div>}
          {activeTab === 'customers' && <CustomersView shopId={currentShopId} />}
          {activeTab === 'expenses' && <ExpensesView shopId={currentShopId} />}
          {activeTab === 'online' && <OnlineOrdersView shopId={currentShopId} />}
          {activeTab === 'settings' && <SettingsView shops={shops} setShops={setShops} isAdmin={user?.role === 'admin'} refresh={refreshData} />}
        </div>
      </main>
    </div>
  );
}

// --- SUB-VIEWS ---

function SettingsView({ shops, setShops, isAdmin, refresh }: { shops: any[], setShops: any, isAdmin?: boolean, refresh?: () => void }) {
  const [newShop, setNewShop] = useState({ name: '', address: '', currency: 'CDF' });
  const [permissions, setPermissions] = useState(() => {
    const saved = localStorage.getItem('pos_permissions');
    return saved ? JSON.parse(saved) : {
      canSell: true,
      canViewInventory: true,
      canEditInventory: false,
      canDeleteProducts: false,
      canViewSales: true,
      canDeleteSales: false,
      canViewDashboard: false,
      canExport: false,
      canApplyDiscount: false,
      canViewCostPrice: false,
    };
  });

  useEffect(() => {
    localStorage.setItem('pos_permissions', JSON.stringify(permissions));
  }, [permissions]);

  const addShop = async () => {
    if (!newShop.name) return;
    try {
      const shop = await api.createShop(newShop);
      setShops([...shops, shop]);
      setNewShop({ name: '', address: '', currency: 'CDF' });
      alert("Boutique créée avec succès !");
    } catch (err: any) {
      alert('Erreur: ' + err.message);
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto space-y-8 pb-24 h-full overflow-y-auto">
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center">
            <Store className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-800 uppercase tracking-tighter">Gestion des Boutiques</h2>
            <p className="text-sm text-slate-500">Ajoutez et configurez vos points de vente</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <div className="space-y-2">
            <label className="text-[10px] font-black text-slate-400 uppercase ml-1">Nom</label>
            <input 
              type="text" 
              placeholder="Ex: Boutique Centre"
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-bold"
              value={newShop.name}
              onChange={e => setNewShop({...newShop, name: e.target.value})}
            />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-black text-slate-400 uppercase ml-1">Adresse</label>
            <input 
              type="text" 
              placeholder="Ville, Quartier..."
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-bold"
              value={newShop.address}
              onChange={e => setNewShop({...newShop, address: e.target.value})}
            />
          </div>
          <div className="flex items-end">
            <button 
              onClick={addShop}
              className="w-full bg-indigo-600 text-white font-black py-3.5 rounded-xl hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-200 text-sm uppercase tracking-wider"
            >
              <Plus className="w-5 h-5" />
              Créer
            </button>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Vos Boutiques Actives</h3>
          {shops.map(shop => (
            <div key={shop.id} className="flex items-center justify-between p-4 bg-slate-50 border border-slate-100 rounded-2xl group hover:border-indigo-200 transition-colors">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-xl shadow-sm">
                  🏬
                </div>
                <div>
                  <h4 className="font-bold text-slate-800">{shop.name}</h4>
                  <p className="text-[10px] text-slate-500 font-medium uppercase tracking-tighter">{shop.address || 'Aucune adresse'}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="bg-emerald-100 text-emerald-600 text-[9px] font-black px-2 py-1 rounded-md uppercase tracking-tighter">Opérationnelle</span>
                <button 
                  onClick={async () => {
                    const source = prompt(`Depuis quelle boutique copier les produits ?\n\nBoutiques disponibles :\n${shops.filter(s => s.id !== shop.id).map(s => `- ${s.name}`).join('\n') || 'Aucune autre boutique'}`);
                    if (!source) return;
                    const sourceShop = shops.find(s => s.name.toLowerCase() === source.toLowerCase() && s.id !== shop.id);
                    if (!sourceShop) { alert('Boutique source non trouvée'); return; }
                    try {
                      const res = await api.copyProducts(sourceShop.id, shop.id);
                      alert(`${res.copied} produits copiés vers ${shop.name} (${res.total} au total dans ${sourceShop.name})`);
                      refresh?.();
                    } catch (err: any) { alert('Erreur: ' + err.message); }
                  }}
                  className="p-2 text-slate-400 hover:text-emerald-600 transition-colors"
                  title="Copier les produits"
                >
                  <Package className="w-5 h-5" />
                </button>
                <button 
                  onClick={() => alert(`Ouverture des paramètres pour ${shop.name}`)}
                  className="p-2 text-slate-400 hover:text-indigo-600 transition-colors"
                >
                  <Settings className="w-5 h-5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Permissions des Vendeurs — Admin seulement */}
      {isAdmin && (
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-800 uppercase tracking-tighter">Permissions Vendeurs</h2>
            <p className="text-sm text-slate-500">Activez ou désactivez les actions autorisées pour les vendeurs</p>
          </div>
        </div>

        <div className="space-y-3">
          <PermissionRow label="Utiliser la caisse" desc="Enregistrer des ventes" checked={permissions.canSell} onChange={(v: boolean) => setPermissions({...permissions, canSell: v})} />
          <PermissionRow label="Voir l'inventaire" desc="Consulter les produits et le stock" checked={permissions.canViewInventory} onChange={(v: boolean) => setPermissions({...permissions, canViewInventory: v})} />
          <PermissionRow label="Modifier le stock" desc="Ajouter/modifier des produits" checked={permissions.canEditInventory} onChange={(v: boolean) => setPermissions({...permissions, canEditInventory: v})} />
          <PermissionRow label="Supprimer des produits" desc="Retirer des articles du catalogue" checked={permissions.canDeleteProducts} onChange={(v: boolean) => setPermissions({...permissions, canDeleteProducts: v})} />
          <PermissionRow label="Voir l'historique des ventes" desc="Consulter les ventes passées" checked={permissions.canViewSales} onChange={(v: boolean) => setPermissions({...permissions, canViewSales: v})} />
          <PermissionRow label="Supprimer des ventes" desc="Annuler/retirer des ventes" checked={permissions.canDeleteSales} onChange={(v: boolean) => setPermissions({...permissions, canDeleteSales: v})} />
          <PermissionRow label="Voir le tableau de bord" desc="Accès aux statistiques" checked={permissions.canViewDashboard} onChange={(v: boolean) => setPermissions({...permissions, canViewDashboard: v})} />
          <PermissionRow label="Exporter les données" desc="Télécharger rapports et données" checked={permissions.canExport} onChange={(v: boolean) => setPermissions({...permissions, canExport: v})} />
          <PermissionRow label="Appliquer des remises" desc="Réduire le prix lors des ventes" checked={permissions.canApplyDiscount} onChange={(v: boolean) => setPermissions({...permissions, canApplyDiscount: v})} />
          <PermissionRow label="Voir les prix d'achat" desc="Accès aux marges bénéficiaires" checked={permissions.canViewCostPrice} onChange={(v: boolean) => setPermissions({...permissions, canViewCostPrice: v})} />
        </div>
      </div>
      )}

      {/* Liste des Vendeurs — Admin seulement */}
      {isAdmin && <VendeursView />}

      <div className="h-20" />
    </div>
  );
}

function PermissionRow({ label, desc, checked, onChange }: { label: string, desc: string, checked: boolean, onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between p-4 bg-slate-50 border border-slate-100 rounded-2xl hover:border-indigo-200 transition-colors cursor-pointer group">
      <div>
        <p className="text-sm font-bold text-slate-800">{label}</p>
        <p className="text-[11px] text-slate-500">{desc}</p>
      </div>
      <div className="relative">
        <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="sr-only peer" />
        <div className="w-11 h-6 bg-slate-300 peer-checked:bg-indigo-600 rounded-full transition-colors" />
        <div className="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform peer-checked:translate-x-5" />
      </div>
    </label>
  );
}

function VendeursView() {
  const [users, setUsers] = useState<any[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '' });

  useEffect(() => {
    api.getUsers().then(setUsers).catch(console.error);
  }, []);

  const handleAdd = async () => {
    if (!newUser.name || !newUser.email) return;
    try {
      await api.createUser({ ...newUser, role: 'vendeur' });
      const updated = await api.getUsers();
      setUsers(updated);
      setNewUser({ name: '', email: '', password: '' });
      setShowAdd(false);
    } catch (err: any) {
      alert('Erreur: ' + err.message);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-800 uppercase tracking-tighter">Équipe</h2>
            <p className="text-sm text-slate-500">Gérez les comptes de votre équipe</p>
          </div>
        </div>
        <button onClick={() => setShowAdd(!showAdd)} className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-bold hover:bg-indigo-700">
          <Plus className="w-4 h-4" /> Ajouter
        </button>
      </div>

      {showAdd && (
        <div className="mb-6 p-4 bg-indigo-50 rounded-2xl border border-indigo-100 space-y-3">
          <input placeholder="Nom" value={newUser.name} onChange={e => setNewUser({...newUser, name: e.target.value})} className="w-full px-4 py-2 bg-white border border-indigo-200 rounded-xl text-sm" />
          <input placeholder="Email" value={newUser.email} onChange={e => setNewUser({...newUser, email: e.target.value})} className="w-full px-4 py-2 bg-white border border-indigo-200 rounded-xl text-sm" />
          <input placeholder="Mot de passe" type="password" value={newUser.password} onChange={e => setNewUser({...newUser, password: e.target.value})} className="w-full px-4 py-2 bg-white border border-indigo-200 rounded-xl text-sm" />
          <div className="flex gap-2">
            <button onClick={() => setShowAdd(false)} className="flex-1 py-2 text-sm font-bold text-slate-500">Annuler</button>
            <button onClick={handleAdd} className="flex-1 py-2 text-sm font-bold bg-indigo-600 text-white rounded-xl">Créer</button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {users.map(u => (
          <div key={u.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
            <div className="flex items-center gap-3">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold ${u.role === 'admin' ? 'bg-amber-500' : 'bg-blue-500'}`}>
                {u.name?.charAt(0)?.toUpperCase()}
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800">{u.name}</p>
                <p className="text-[10px] text-slate-500">{u.email}</p>
              </div>
            </div>
            <span className={`text-[9px] font-black px-2 py-1 rounded-md uppercase ${u.role === 'admin' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>
              {u.role}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function POSView({ products, cart, addToCart, removeFromCart, updateQty, total, onProcess, searchQuery, setSearchQuery }: any) {
  const [showScanner, setShowScanner] = useState(false);

  const handleScan = (code: string) => {
    setShowScanner(false);
    setSearchQuery(code);
    // Chercher le produit par SKU
    const found = products.find((p: any) => p.sku === code);
    if (found) {
      addToCart(found);
      setSearchQuery('');
    }
  };

  return (
    <div className="h-full flex flex-col lg:flex-row">
      <div className="flex-1 flex flex-col p-6 overflow-hidden">
        <div className="relative mb-6">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input 
            type="text" 
            placeholder="Rechercher un produit (Nom, SKU, Scan...)"
            className="w-full pl-12 pr-12 py-3.5 bg-white border border-slate-200 rounded-2xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all shadow-sm"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button 
            onClick={() => setShowScanner(true)}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors"
          >
            <Camera className="w-4 h-4" />
          </button>
        </div>
        
        {showScanner && <BarcodeScanner onScan={handleScan} onClose={() => setShowScanner(false)} />}
        
        <div className="flex-1 overflow-y-auto grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 pb-6">
          {products.map((p: Product) => (
            <div 
              key={p.id} 
              onClick={() => addToCart(p)}
              className={`group bg-white p-4 rounded-2xl border border-slate-200 hover:border-indigo-500 hover:shadow-xl hover:shadow-indigo-500/10 transition-all cursor-pointer relative overflow-hidden flex flex-col ${p.stock <= 0 ? 'opacity-60 grayscale' : ''}`}
            >
              <div className="flex-1">
                <div className="flex justify-between items-start mb-2">
                  <span className="text-[10px] uppercase font-bold text-indigo-500 tracking-wider bg-indigo-50 px-2 py-0.5 rounded">{p.category}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${p.stock <= p.minStock ? 'bg-red-50 text-red-600 border-red-100' : 'bg-slate-50 text-slate-500 border-slate-100'}`}>
                    Stock: {p.stock}
                  </span>
                </div>
                <h3 className="font-bold text-slate-800 line-clamp-2 leading-snug mb-2 group-hover:text-indigo-600 transition-colors">{p.name}</h3>
              </div>
              <div className="mt-4 flex items-center justify-between pt-4 border-t border-slate-50">
                <span className="text-xl font-black text-slate-900">{p.price.toFixed(2)} CDF</span>
                <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-all">
                  <Plus className="w-5 h-5" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="w-full lg:w-[400px] bg-white border-l border-slate-200 flex flex-col shadow-2xl">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-5 h-5 text-indigo-600" />
            <h3 className="font-bold text-slate-800">Panier actuel</h3>
          </div>
          <span className="bg-slate-100 text-slate-600 text-xs font-bold px-2 py-1 rounded-full">{cart.length} articles</span>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-4 opacity-60">
              <ShoppingCart className="w-16 h-16 stroke-[1.5]" />
              <p className="text-sm font-medium">Panier vide</p>
            </div>
          ) : (
            cart.map((item: any) => (
              <div key={item.product.id} className="flex gap-4 p-3 bg-slate-50 rounded-xl border border-slate-100 group animate-in slide-in-from-right-5 duration-200">
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-bold text-slate-800 truncate">{item.product.name}</h4>
                  <p className="text-xs text-slate-500 mt-1">{item.product.price.toFixed(2)} CDF / unité</p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className="flex items-center gap-2 bg-white rounded-lg border border-slate-200 p-1 shadow-sm">
                    <button onClick={() => updateQty(item.product.id, -1)} className="p-1 hover:bg-slate-100 rounded text-slate-600"><Minus className="w-3 h-3" /></button>
                    <span className="text-xs font-bold w-6 text-center">{item.qty}</span>
                    <button onClick={() => updateQty(item.product.id, 1)} className="p-1 hover:bg-slate-100 rounded text-slate-600"><Plus className="w-3 h-3" /></button>
                  </div>
                  <button onClick={() => removeFromCart(item.product.id)} className="text-red-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-6 bg-slate-50 border-t border-slate-200 space-y-4">
          <div className="space-y-2">
            <div className="flex justify-between text-sm text-slate-500">
              <span>Sous-total</span>
              <span>{(total / 1.1).toFixed(2)} CDF</span>
            </div>
            <div className="flex justify-between text-sm text-slate-500">
              <span>TVA (approx. 10%)</span>
              <span>{(total - (total / 1.1)).toFixed(2)} CDF</span>
            </div>
            <div className="h-px bg-slate-200 my-2" />
            <div className="flex justify-between text-2xl font-black text-slate-900">
              <span>Total</span>
              <span>{total.toFixed(2)} CDF</span>
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-3 pt-2">
            <PaymentBtn icon={<Banknote />} label="Espèces" color="emerald" onClick={() => onProcess('cash')} disabled={cart.length === 0} />
            <PaymentBtn icon={<CreditCard />} label="Carte" color="blue" onClick={() => onProcess('card')} disabled={cart.length === 0} />
            <PaymentBtn icon={<Smartphone />} label="Mobile" color="orange" onClick={() => onProcess('mobile_money')} disabled={cart.length === 0} />
            <PaymentBtn icon={<History />} label="Crédit" color="indigo" onClick={() => onProcess('credit')} disabled={cart.length === 0} />
          </div>
        </div>
      </div>
    </div>
  );
}

function DashboardView({ sales, products }: { sales: Sale[], products: Product[] }) {
  const stats = useMemo(() => {
    const revenue = sales.reduce((acc, s) => acc + s.total, 0);
    const avgBasket = sales.length ? revenue / sales.length : 0;
    const lowStock = products.filter(p => p.stock <= p.minStock).length;
    return { revenue, salesCount: sales.length, avgBasket, lowStock };
  }, [sales, products]);

  const chartData = useMemo(() => {
    const last7Days = Array.from({length: 7}).map((_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - i);
      return format(d, 'dd/MM');
    }).reverse();

    return last7Days.map(day => {
      const daySales = sales.filter(s => format(s.timestamp, 'dd/MM') === day);
      return {
        name: day,
        ventes: daySales.reduce((acc, s) => acc + s.total, 0)
      };
    });
  }, [sales]);

  return (
    <div className="p-4 md:p-8 overflow-y-auto h-full space-y-4 md:space-y-8 pb-10">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6 shrink-0">
        <StatCard title="CA Total" value={`${stats.revenue.toFixed(1)} CDF`} icon={<TrendingUp size={20} className="text-emerald-500" />} trend="+12%" color="emerald" />
        <StatCard title="Ventes" value={stats.salesCount.toString()} icon={<ShoppingCart size={20} className="text-blue-500" />} color="blue" />
        <StatCard title="Panier" value={`${stats.avgBasket.toFixed(1)} CDF`} icon={<Users size={20} className="text-purple-500" />} color="purple" />
        <StatCard title="Ruptures" value={stats.lowStock.toString()} icon={<PackageX size={20} className={stats.lowStock > 0 ? 'text-red-500' : 'text-emerald-500'} />} color={stats.lowStock > 0 ? 'red' : 'emerald'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-8">
        <div className="lg:col-span-2 bg-white p-4 md:p-6 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4 md:mb-8">
            <h3 className="text-sm md:text-lg font-bold text-slate-800 uppercase tracking-wider">Évolution</h3>
          </div>
          <div className="h-48 md:h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 0, right: 0, left: -30, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 10}} dy={5} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 10}} />
                <Tooltip 
                  cursor={{fill: '#f8fafc'}}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)', fontSize: '10px' }}
                />
                <Bar dataKey="ventes" fill="#6366f1" radius={[4, 4, 0, 0]} barSize={window.innerWidth < 768 ? 20 : 40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-4 md:p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col">
          <h3 className="text-sm md:text-lg font-bold text-slate-800 mb-4 md:mb-6 uppercase tracking-wider">Top Produits</h3>
          <div className="flex-1 space-y-4">
            {products.sort((a, b) => b.price - a.price).slice(0, 5).map((p, i) => (
              <div key={p.id} className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center font-bold text-slate-400 text-[10px] shrink-0">{i+1}</div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-800 truncate uppercase tracking-tighter">{p.name}</p>
                </div>
                <div className="text-right text-xs font-black text-slate-900 shrink-0">{p.price.toFixed(1)} CDF</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Dashboard cleaned up

function InventoryView({ products, refresh, canEdit, canDelete, currentShopId }: { products: Product[], refresh: () => void, canEdit?: boolean, canDelete?: boolean, currentShopId?: string }) {
  const [isAdding, setIsAdding] = useState(false);
  const [stockModal, setStockModal] = useState<{product: any, qty: number} | null>(null);
  const [newProd, setNewProd] = useState<Partial<Product>>({
    name: '', sku: '', category: 'Epicerie', price: 0, costPrice: 0, stock: 0, minStock: 5, unit: 'pce', taxRate: 0.1
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createProduct({ ...newProd, shopId: currentShopId });
      setIsAdding(false);
      refresh();
    } catch (err: any) {
      alert('Erreur: ' + err.message);
    }
  };

  const handleAddStock = async () => {
    if (!stockModal || stockModal.qty <= 0) return;
    try {
      await api.createStockMovement({
        productId: stockModal.product.id,
        type: 'in',
        qty: stockModal.qty,
        reason: 'Réapprovisionnement',
        shopId: currentShopId,
      });
      setStockModal(null);
      refresh();
      alert('Stock ajouté avec succès !');
    } catch (err: any) {
      alert('Erreur: ' + err.message);
    }
  };

  return (
    <div className="p-8 h-full flex flex-col overflow-hidden">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h3 className="text-2xl font-black text-slate-900">Gestion des Stocks</h3>
          <p className="text-slate-500">Supervisez et ajustez votre inventaire en temps réel</p>
        </div>
        {canEdit && (
        <div className="flex items-center gap-2">
          <button onClick={() => exportInventoryPDF(products)} className="flex items-center gap-1 px-3 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700">
            <Printer className="w-3 h-3" /> PDF
          </button>
          <button onClick={() => exportInventoryExcel(products)} className="flex items-center gap-1 px-3 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700">
            <Printer className="w-3 h-3" /> Excel
          </button>
          <button 
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 font-bold shadow-lg shadow-indigo-600/20 transition-all hover:-translate-y-0.5"
          >
            <Plus className="w-5 h-5" />
            Nouveau Produit
          </button>
        </div>
        )}
      </div>

      <div className="flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/50 border-b border-slate-200">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase tracking-wider">SKU</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase tracking-wider">Produit</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase tracking-wider">Catégorie</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase tracking-wider">Prix de Vente</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase tracking-wider text-center">Stock</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase tracking-wider">Statut</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map(p => (
                <tr key={p.id} className="hover:bg-slate-50/50 transition-colors group">
                  <td className="px-6 py-4 text-sm font-mono text-slate-500 uppercase tracking-tighter">{p.sku}</td>
                  <td className="px-6 py-4">
                    <p className="text-sm font-bold text-slate-800">{p.name}</p>
                    <p className="text-[10px] text-slate-400 font-medium">Coût: {p.costPrice.toFixed(2)} CDF</p>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-xs font-semibold px-2.5 py-1 bg-slate-100 text-slate-600 rounded-lg">{p.category}</span>
                  </td>
                  <td className="px-6 py-4 text-sm font-black text-slate-900">{p.price.toFixed(2)} CDF</td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col items-center gap-1">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-bold ${p.stock <= p.minStock ? 'text-red-500' : 'text-slate-700'}`}>{p.stock} {p.unit}</span>
                        {canEdit && (
                          <button onClick={() => setStockModal({product: p, qty: 0})} className="p-1 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 transition-colors">
                            <Plus className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div 
                          className={`h-full ${p.stock <= p.minStock ? 'bg-red-500' : 'bg-emerald-500'}`} 
                          style={{ width: `${Math.min(100, (p.stock / (p.minStock * 3)) * 100)}%` }} 
                        />
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {p.stock <= 0 ? (
                      <span className="flex items-center gap-1.5 text-[10px] font-bold text-red-600 bg-red-50 px-2 py-1 rounded-full w-fit border border-red-100 uppercase">Rupture</span>
                    ) : p.stock <= p.minStock ? (
                      <span className="flex items-center gap-1.5 text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-1 rounded-full w-fit border border-amber-100 uppercase">Alerte réappro</span>
                    ) : (
                      <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full w-fit border border-emerald-100 uppercase">OK</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"><History className="w-4 h-4" /></button>
                      {canDelete && <button className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {isAdding && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden">
            <div className="p-8 border-b border-slate-100 bg-indigo-600 text-white">
              <h3 className="text-2xl font-bold">Nouveau Produit</h3>
              <p className="text-indigo-100 text-sm mt-1">Ajoutez un nouvel article à votre catalogue</p>
            </div>
            <form onSubmit={handleAdd} className="p-8 space-y-6">
              <div className="grid grid-cols-2 gap-6">
                <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Désignation</label>
                  <input required value={newProd.name} onChange={e => setNewProd({...newProd, name: e.target.value})} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-4 focus:ring-indigo-500/10 outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">SKU / Code-barres</label>
                  <input required value={newProd.sku} onChange={e => setNewProd({...newProd, sku: e.target.value})} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Catégorie</label>
                  <select value={newProd.category} onChange={e => setNewProd({...newProd, category: e.target.value})} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none">
                    <option>Epicerie</option>
                    <option>Boulangerie</option>
                    <option>Produits Frais</option>
                    <option>Boissons</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Prix Achat (HT)</label>
                  <input type="number" step="0.01" value={newProd.costPrice} onChange={e => setNewProd({...newProd, costPrice: parseFloat(e.target.value)})} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Prix Vente (TTC)</label>
                  <input type="number" step="0.01" value={newProd.price} onChange={e => setNewProd({...newProd, price: parseFloat(e.target.value)})} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Stock Initial</label>
                  <input type="number" value={newProd.stock} onChange={e => setNewProd({...newProd, stock: parseInt(e.target.value)})} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Stock Alerte</label>
                  <input type="number" value={newProd.minStock} onChange={e => setNewProd({...newProd, minStock: parseInt(e.target.value)})} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none" />
                </div>
              </div>
              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => setIsAdding(false)} className="flex-1 py-4 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-2xl transition-colors">Annuler</button>
                <button type="submit" className="flex-1 py-4 text-sm font-bold bg-indigo-600 text-white rounded-2xl shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 transition-all">Enregistrer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Ajout de Stock */}
      {stockModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden">
            <div className="p-6 bg-emerald-600 text-white">
              <h3 className="text-xl font-bold">Ajouter du Stock</h3>
              <p className="text-emerald-100 text-sm mt-1">{stockModal.product.name}</p>
              <span className="inline-block mt-2 bg-emerald-500/30 text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider">
                📍 Boutique active
              </span>
            </div>
            <div className="p-6 space-y-4">
              <div className="bg-slate-50 rounded-xl p-4 text-center">
                <p className="text-xs text-slate-500 uppercase font-bold">Stock actuel</p>
                <p className="text-3xl font-black text-slate-900">{stockModal.product.stock} {stockModal.product.unit}</p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Quantité à ajouter</label>
                <input 
                  type="number" 
                  min="1"
                  value={stockModal.qty || ''} 
                  onChange={e => setStockModal({...stockModal, qty: parseInt(e.target.value) || 0})} 
                  className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl text-center text-2xl font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  placeholder="0"
                  autoFocus
                />
              </div>
              {stockModal.qty > 0 && (
                <div className="bg-emerald-50 rounded-xl p-4 text-center">
                  <p className="text-xs text-emerald-600 uppercase font-bold">Nouveau stock</p>
                  <p className="text-3xl font-black text-emerald-700">{stockModal.product.stock + stockModal.qty} {stockModal.product.unit}</p>
                </div>
              )}
              <div className="flex gap-3 pt-2">
                <button onClick={() => setStockModal(null)} className="flex-1 py-4 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-2xl">Annuler</button>
                <button onClick={handleAddStock} disabled={stockModal.qty <= 0} className="flex-1 py-4 text-sm font-bold bg-emerald-600 text-white rounded-2xl shadow-lg shadow-emerald-600/20 hover:bg-emerald-700 disabled:opacity-50">
                  Confirmer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

function SalesHistoryView({ sales, canDelete }: { sales: Sale[], canDelete?: boolean }) {
  return (
    <div className="p-8 h-full flex flex-col overflow-hidden">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h3 className="text-2xl font-black text-slate-900">Historique des Ventes</h3>
          <p className="text-slate-500">Consultez tous les tickets émis et leur statut de synchronisation</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => exportSalesPDF(sales)} className="flex items-center gap-1 px-3 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700">
            <Printer className="w-3 h-3" /> PDF
          </button>
          <button onClick={() => exportSalesExcel(sales)} className="flex items-center gap-1 px-3 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700">
            <Printer className="w-3 h-3" /> Excel
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm flex-1 overflow-hidden flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase">ID Vente</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase">Date & Heure</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase">Articles</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase">Mode</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase">Total</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase">Statut</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-400 uppercase">Ticket</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sales.map(s => (
                <tr key={s.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-6 py-4 text-sm font-mono text-indigo-600 font-bold uppercase tracking-tight">#{s.id.slice(0, 8)}</td>
                  <td className="px-6 py-4 text-sm text-slate-600">{format(s.timestamp, 'dd MMM yyyy, HH:mm', { locale: fr })}</td>
                  <td className="px-6 py-4 text-sm font-bold text-slate-700">{s.items.reduce((acc, i) => acc + i.qty, 0)} items</td>
                  <td className="px-6 py-4">
                    <span className="capitalize text-xs font-semibold px-2 py-1 bg-slate-100 text-slate-500 rounded">{s.paymentMethod.replace('_', ' ')}</span>
                  </td>
                  <td className="px-6 py-4 text-sm font-black text-slate-900">{s.total.toFixed(2)} CDF</td>
                  <td className="px-6 py-4">
                    {s.status === 'synced' ? (
                      <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100 uppercase">Synchronisé</span>
                    ) : (
                      <span className="flex items-center gap-1.5 text-[10px] font-bold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-100 uppercase">En attente</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1">
                      <button className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"><Printer className="w-4 h-4" /></button>
                      {canDelete && <button className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// --- HELPERS ---

function NavItem({ active, onClick, icon, label }: any) {
  return (
    <button 
      onClick={onClick}
      className={`w-full flex items-center gap-3 p-3 lg:px-4 rounded-xl transition-all duration-200 group relative ${
        active 
          ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/40' 
          : 'text-slate-400 hover:text-white hover:bg-slate-800'
      }`}
    >
      <div className={`transition-transform duration-200 ${active ? 'scale-110' : 'group-hover:scale-110'}`}>{icon}</div>
      <span className="text-sm font-bold hidden lg:block tracking-wide">{label}</span>
      {active && <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-white rounded-r-full hidden lg:block" />}
    </button>
  );
}

function MobileNavItem({ active, onClick, icon, label }: any) {
  return (
    <button 
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-1 p-2 rounded-xl transition-all duration-200 flex-1 ${
        active 
          ? 'text-indigo-600' 
          : 'text-slate-400'
      }`}
    >
      <div className={`${active ? 'scale-110' : ''}`}>{icon}</div>
      <span className="text-[10px] font-bold tracking-tight">{label}</span>
    </button>
  );
}

function StatCard({ title, value, icon, trend, color }: any) {
  const colors: any = {
    emerald: 'bg-emerald-50 text-emerald-600',
    blue: 'bg-blue-50 text-blue-600',
    purple: 'bg-purple-50 text-purple-600',
    red: 'bg-red-50 text-red-600'
  };
  return (
    <div className="bg-white p-3 md:p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-2 md:gap-4">
      <div className="flex items-start justify-between">
        <div className={`p-1.5 md:p-3 rounded-lg md:rounded-2xl ${colors[color] || 'bg-slate-50'}`}>{icon}</div>
        {trend && (
          <span className={`text-[10px] md:text-xs font-bold px-1.5 py-0.5 rounded-lg ${trend.startsWith('+') ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
            {trend}
          </span>
        )}
      </div>
      <div>
        <p className="text-[10px] md:text-sm font-bold text-slate-400 uppercase tracking-wider truncate">{title}</p>
        <p className="text-lg md:text-3xl font-black text-slate-900 mt-0.5 md:mt-1 truncate">{value}</p>
      </div>
    </div>
  );
}

// ─── VUE CLIENTS ──────────────────────────────────────────────────

function CustomersView({ shopId }: { shopId: string }) {
  const [customers, setCustomers] = useState<any[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [search, setSearch] = useState('');
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', email: '', address: '' });

  useEffect(() => {
    if (shopId) api.getCustomers(shopId, search).then(setCustomers).catch(console.error);
  }, [shopId, search]);

  const handleAdd = async () => {
    if (!newCustomer.name) return;
    try {
      await api.createCustomer({ ...newCustomer, shopId });
      setNewCustomer({ name: '', phone: '', email: '', address: '' });
      setShowAdd(false);
      const updated = await api.getCustomers(shopId);
      setCustomers(updated);
    } catch (err: any) { alert('Erreur: ' + err.message); }
  };

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto h-full overflow-y-auto pb-24">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-2xl font-black text-slate-900">Clients</h3>
          <p className="text-slate-500">{customers.length} client(s) enregistré(s)</p>
        </div>
        <button onClick={() => setShowAdd(!showAdd)} className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-bold hover:bg-indigo-700">
          <UserPlus className="w-4 h-4" /> Nouveau
        </button>
      </div>

      <div className="relative mb-6">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input type="text" placeholder="Rechercher un client..." value={search} onChange={e => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm" />
      </div>

      {showAdd && (
        <div className="mb-6 p-4 bg-indigo-50 rounded-2xl border border-indigo-100 space-y-3">
          <input placeholder="Nom *" value={newCustomer.name} onChange={e => setNewCustomer({...newCustomer, name: e.target.value})} className="w-full px-4 py-2 bg-white border border-indigo-200 rounded-xl text-sm" />
          <input placeholder="Téléphone" value={newCustomer.phone} onChange={e => setNewCustomer({...newCustomer, phone: e.target.value})} className="w-full px-4 py-2 bg-white border border-indigo-200 rounded-xl text-sm" />
          <input placeholder="Email" value={newCustomer.email} onChange={e => setNewCustomer({...newCustomer, email: e.target.value})} className="w-full px-4 py-2 bg-white border border-indigo-200 rounded-xl text-sm" />
          <input placeholder="Adresse" value={newCustomer.address} onChange={e => setNewCustomer({...newCustomer, address: e.target.value})} className="w-full px-4 py-2 bg-white border border-indigo-200 rounded-xl text-sm" />
          <div className="flex gap-2">
            <button onClick={() => setShowAdd(false)} className="flex-1 py-2 text-sm font-bold text-slate-500">Annuler</button>
            <button onClick={handleAdd} className="flex-1 py-2 text-sm font-bold bg-indigo-600 text-white rounded-xl">Créer</button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {customers.map(c => (
          <div key={c.id} className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center font-bold text-sm">
                {c.name?.charAt(0)?.toUpperCase()}
              </div>
              <div>
                <p className="font-bold text-slate-800">{c.name}</p>
                <p className="text-[11px] text-slate-500">{c.phone || '—'} • {c.email || '—'}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {c.phone && (
                <button 
                  onClick={() => {
                    const msg = prompt(`Envoyer un SMS à ${c.name} (${c.phone}) :`);
                    if (msg) api.sendSMS(c.phone, msg, c.id).then(() => alert('SMS envoyé !')).catch(e => alert('Erreur: ' + e.message));
                  }}
                  className="p-2 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100"
                  title="Envoyer SMS"
                >
                  📱
                </button>
              )}
              <span className="text-xs font-bold text-slate-500">{c.totalSpent?.toFixed(0) || 0} CDF</span>
            </div>
          </div>
        ))}
        {customers.length === 0 && <p className="text-center text-slate-400 py-8">Aucun client</p>}
      </div>
    </div>
  );
}

// ─── VUE DÉPENSES ─────────────────────────────────────────────────

function ExpensesView({ shopId }: { shopId: string }) {
  const [expenses, setExpenses] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({ total: 0, byCategory: [] });
  const [showAdd, setShowAdd] = useState(false);
  const [newExpense, setNewExpense] = useState({ category: 'Loyer', description: '', amount: 0 });

  const categories = ['Loyer', 'Salaires', 'Électricité', 'Eau', 'Internet', 'Transport', 'Fournitures', 'Maintenance', 'Autre'];

  useEffect(() => {
    if (shopId) {
      api.getExpenses(shopId).then(setExpenses).catch(console.error);
      api.getExpensesStats(shopId).then(setStats).catch(console.error);
    }
  }, [shopId]);

  const handleAdd = async () => {
    if (!newExpense.amount) return;
    try {
      await api.createExpense({ ...newExpense, shopId });
      setNewExpense({ category: 'Loyer', description: '', amount: 0 });
      setShowAdd(false);
      setExpenses(await api.getExpenses(shopId));
      setStats(await api.getExpensesStats(shopId));
    } catch (err: any) { alert('Erreur: ' + err.message); }
  };

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto h-full overflow-y-auto pb-24">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="text-2xl font-black text-slate-900">Dépenses</h3>
          <p className="text-slate-500">Total : <span className="font-bold text-red-600">{stats.total?.toFixed(0) || 0} CDF</span></p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => exportExpensesPDF(expenses)} className="flex items-center gap-1 px-3 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700">
            <Printer className="w-3 h-3" /> PDF
          </button>
          <button onClick={() => exportExpensesExcel(expenses)} className="flex items-center gap-1 px-3 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700">
            <Printer className="w-3 h-3" /> Excel
          </button>
          <button onClick={() => setShowAdd(!showAdd)} className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-bold hover:bg-red-700">
            <Plus className="w-4 h-4" /> Dépense
          </button>
        </div>
      </div>

      {showAdd && (
        <div className="mb-6 p-4 bg-red-50 rounded-2xl border border-red-100 space-y-3">
          <select value={newExpense.category} onChange={e => setNewExpense({...newExpense, category: e.target.value})} className="w-full px-4 py-2 bg-white border border-red-200 rounded-xl text-sm">
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <input placeholder="Description" value={newExpense.description} onChange={e => setNewExpense({...newExpense, description: e.target.value})} className="w-full px-4 py-2 bg-white border border-red-200 rounded-xl text-sm" />
          <input type="number" placeholder="Montant (CDF)" value={newExpense.amount || ''} onChange={e => setNewExpense({...newExpense, amount: parseFloat(e.target.value) || 0})} className="w-full px-4 py-2 bg-white border border-red-200 rounded-xl text-sm" />
          <div className="flex gap-2">
            <button onClick={() => setShowAdd(false)} className="flex-1 py-2 text-sm font-bold text-slate-500">Annuler</button>
            <button onClick={handleAdd} className="flex-1 py-2 text-sm font-bold bg-red-600 text-white rounded-xl">Ajouter</button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {expenses.map(e => (
          <div key={e.id} className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-2xl">
            <div>
              <p className="font-bold text-slate-800">{e.category}</p>
              <p className="text-[11px] text-slate-500">{e.description || '—'}</p>
            </div>
            <span className="text-sm font-black text-red-600">-{e.amount?.toFixed(0)} CDF</span>
          </div>
        ))}
        {expenses.length === 0 && <p className="text-center text-slate-400 py-8">Aucune dépense</p>}
      </div>
    </div>
  );
}

// ─── VUE COMMANDES EN LIGNE ───────────────────────────────────────

function OnlineOrdersView({ shopId }: { shopId: string }) {
  const [orders, setOrders] = useState<any[]>([]);

  useEffect(() => {
    if (shopId) api.getOnlineOrders(shopId).then(setOrders).catch(console.error);
  }, [shopId]);

  const handleStatus = async (id: string, status: string) => {
    try {
      await api.updateOrderStatus(id, status);
      setOrders(await api.getOnlineOrders(shopId));
    } catch (err: any) { alert('Erreur: ' + err.message); }
  };

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto h-full overflow-y-auto pb-24">
      <div className="mb-6">
        <h3 className="text-2xl font-black text-slate-900">Commandes en ligne</h3>
        <p className="text-slate-500">Gérez les commandes de votre catalogue en ligne</p>
      </div>

      <div className="space-y-3">
        {orders.map(o => (
          <div key={o.id} className="p-4 bg-white border border-slate-200 rounded-2xl">
            <div className="flex justify-between items-start mb-2">
              <div>
                <p className="font-bold text-slate-800">{o.customerName}</p>
                <p className="text-[11px] text-slate-500">{o.customerPhone} • {o.customerAddress}</p>
              </div>
              <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${o.status === 'pending' ? 'bg-amber-100 text-amber-700' : o.status === 'confirmed' ? 'bg-blue-100 text-blue-700' : o.status === 'delivered' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                {o.status}
              </span>
            </div>
            <p className="text-sm font-black text-slate-900 mb-2">{o.total?.toFixed(0)} CDF</p>
            <div className="flex gap-2">
              {o.status === 'pending' && <>
                <button onClick={() => handleStatus(o.id, 'confirmed')} className="text-xs font-bold px-3 py-1 bg-blue-600 text-white rounded-lg">Confirmer</button>
                <button onClick={() => handleStatus(o.id, 'cancelled')} className="text-xs font-bold px-3 py-1 bg-red-600 text-white rounded-lg">Annuler</button>
              </>}
              {o.status === 'confirmed' && <button onClick={() => handleStatus(o.id, 'delivered')} className="text-xs font-bold px-3 py-1 bg-emerald-600 text-white rounded-lg">Livré</button>}
            </div>
          </div>
        ))}
        {orders.length === 0 && <p className="text-center text-slate-400 py-8">Aucune commande</p>}
      </div>

      {/* Lien catalogue */}
      <div className="mt-8 p-4 bg-indigo-50 rounded-2xl border border-indigo-100">
        <p className="text-sm font-bold text-indigo-800 mb-2">🔗 Lien de votre catalogue en ligne :</p>
        <p className="text-xs text-indigo-600 break-all">
          {window.location.origin}/api/online/catalogue?shopId={shopId}
        </p>
        <p className="text-[10px] text-indigo-500 mt-2">Partagez ce lien à vos clients pour qu'ils passent commande</p>
      </div>
    </div>
  );
}

function PaymentBtn({ icon, label, color, onClick, disabled }: any) {
  const themes: any = {
    emerald: 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20',
    blue: 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/20',
    orange: 'bg-orange-600 hover:bg-orange-700 shadow-orange-600/20',
    indigo: 'bg-slate-800 hover:bg-slate-900 shadow-slate-800/20'
  };
  return (
    <button 
      disabled={disabled}
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-2 p-4 rounded-2xl text-white font-bold transition-all shadow-lg active:scale-95 disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed ${themes[color]}`}
    >
      {icon}
      <span className="text-xs uppercase tracking-tighter">{label}</span>
    </button>
  );
}
