import { Component, OnInit, computed, signal } from '@angular/core';
import { CurrencyPipe, NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from './services/api.service';
import { AuthService } from './services/auth.service';
import { CartService } from './services/cart.service';
import { AdminUser, Category, Product } from './models';

@Component({
  selector: 'app-root',
  imports: [CurrencyPipe, FormsModule, NgFor, NgIf],
  templateUrl: './app.html',
  styleUrls: ['./app.css', './admin.css', './validation.css', './admin-overlay.css']
})
export class App implements OnInit {
  readonly path = signal(location.pathname);
  readonly isAuthScreen = computed(() => ['/login', '/registro', '/recuperar', '/reset-password'].includes(this.path()));
  readonly isAdminPage = computed(() => this.path() === '/admin');
  readonly authScreenMode = computed<'login' | 'register' | 'forgot' | 'reset'>(() => this.path() === '/registro' ? 'register' : this.path() === '/recuperar' ? 'forgot' : this.path() === '/reset-password' ? 'reset' : 'login');
  readonly products = signal<Product[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly query = signal('');
  readonly category = signal('');
  readonly sort = signal('featured');
  readonly onlyAvailable = signal(false);
  readonly visibleProducts = computed(() => [...this.products()].filter(product => !this.onlyAvailable() || product.stock > 0).sort((a, b) => this.sort() === 'price-asc' ? a.price - b.price : this.sort() === 'price-desc' ? b.price - a.price : a.name.localeCompare(b.name)));
  readonly selected = signal<Product | null>(null);
  readonly selectedQuantity = signal(1);
  readonly quantities = signal<Record<number, number>>({});
  readonly cartOpen = signal(false);
  readonly authOpen = signal(false);
  readonly forgotOpen = signal(false);
  readonly resetOpen = signal(false);
  readonly authMode = signal<'login' | 'register'>('login');
  readonly adminOpen = signal(false);
  readonly adminPanelOpen = signal(false);
  readonly adminProducts = signal<Product[]>([]);
  readonly adminUsers = signal<AdminUser[]>([]);
  readonly dashboard = signal<{ inventory: { products: number; units: number; lowStock: number }; sales: { orders: number; revenue: number }; recentOrders: { id: number; customer: string; total: number; createdAt: string }[] } | null>(null);
  readonly message = signal('');
  readonly error = signal('');
  readonly loading = signal(true);
  readonly form = signal({ name: '', email: '', phone: '', password: '' });
  readonly touched = signal<Record<string, boolean>>({});
  readonly registrationErrors = computed(() => {
    const value = this.form();
    return {
      name: value.name.trim().length < 3 ? 'Escribe al menos 3 caracteres.' : '',
      email: !value.email ? 'El correo es obligatorio.' : !/^\S+@\S+\.\S+$/.test(value.email) ? 'Escribe un correo válido.' : '',
      phone: value.phone && !/^\d{10}$/.test(value.phone) ? 'Escribe 10 dígitos.' : '',
      password: !value.password ? 'La contraseña es obligatoria.' : !/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(value.password) ? 'Usa 8 caracteres, una letra y un número.' : ''
    };
  });
  readonly recoveryForm = signal({ email: '', method: 'email', phone: '' });
  readonly recoveryMessage = signal('');
  readonly resetForm = signal({ email: '', token: '', password: '' });
  readonly productForm = signal({ id: 0, name: '', description: '', price: 0, stock: 0, categoryId: 0, imageUrl: '' });
  readonly imageQuery = signal('joya dorada');
  readonly imageResults = signal<{ id: string; url: string; alt: string }[]>([]);
  readonly isAdmin = computed(() => this.auth.user()?.role === 'ADMIN');

  constructor(readonly api: ApiService, readonly auth: AuthService, readonly cart: CartService) {}
  ngOnInit() {
    window.addEventListener('popstate', () => this.path.set(location.pathname));
    this.loadCategories(); this.loadProducts(); this.readResetLink(); this.readPaymentReturn(); if (this.isAdminPage()) this.loadDashboard();
  }
  loadCategories() { this.api.categories().subscribe({ next: data => this.categories.set(data) }); }
  loadProducts() {
    this.loading.set(true);
    this.api.products(this.query(), this.category()).subscribe({ next: data => { this.products.set(data); this.loading.set(false); }, error: () => { this.error.set('No se pudo conectar con la API. Inicia el backend en el puerto 3000.'); this.loading.set(false); } });
  }
  search() { this.loadProducts(); }
  navigate(path: string) {
    this.error.set('');
    this.message.set('');
    this.recoveryMessage.set('');
    history.pushState(null, '', path);
    this.path.set(location.pathname);
    window.scrollTo({ top: 0 });
    if (path === '/admin') this.loadDashboard();
    if (path === '/') this.loadProducts();
  }
  openAuth(mode: 'login' | 'register') { this.navigate(mode === 'login' ? '/login' : '/registro'); }
  openForgot() { this.navigate('/recuperar'); }
  setAuth(field: 'name' | 'email' | 'password' | 'phone', value: string) {
    this.form.set({ ...this.form(), [field]: value });
    this.touched.set({ ...this.touched(), [field]: true });
  }
  setRecovery(field: 'email' | 'method' | 'phone', value: string) { this.recoveryForm.set({ ...this.recoveryForm(), [field]: value }); }
  setReset(field: 'email' | 'password', value: string) { this.resetForm.set({ ...this.resetForm(), [field]: value }); }
  setProduct(field: 'name' | 'description' | 'imageUrl', value: string) { this.productForm.set({ ...this.productForm(), [field]: value }); }
  setProductNumber(field: 'price' | 'stock' | 'categoryId', value: string) { this.productForm.set({ ...this.productForm(), [field]: Number(value) }); }
  submitAuth() {
    const data = this.form();
    if (this.authScreenMode() === 'register') {
      this.touched.set({ name: true, email: true, phone: true, password: true });
      if (Object.values(this.registrationErrors()).some(Boolean)) return;
    }
    const action = this.authScreenMode() === 'register'
      ? this.auth.register(data)
      : this.auth.login({ email: data.email, password: data.password });
    action.subscribe({ next: response => { this.authOpen.set(false); this.message.set(response.message); this.form.set({ name: '', email: '', phone: '', password: '' }); this.navigate('/'); }, error: err => this.error.set(err.error?.message || 'Revisa tus datos e intenta de nuevo.') });
  }
  quantityFor(product: Product) { return this.quantities()[product.id] || 1; }
  changeQuantity(product: Product, change: number) { const quantity = Math.max(1, Math.min(product.stock, this.quantityFor(product) + change)); this.quantities.set({ ...this.quantities(), [product.id]: quantity }); }
  add(product: Product, quantity = this.quantityFor(product)) { if (!this.auth.user()) return this.openAuth('login'); this.cart.add(product, quantity); this.message.set(`${quantity} pieza(s) de ${product.name} se agregaron a la bolsa.`); }
  addSelected(product: Product) { this.add(product, this.selectedQuantity()); this.selected.set(null); this.selectedQuantity.set(1); }
  submitRecovery() {
    const data = this.recoveryForm();
    this.error.set(''); this.recoveryMessage.set('');
    this.api.request<{ message: string; developmentLink?: string }>('/auth/forgot-password', 'post', data).subscribe({ next: response => {
      this.recoveryMessage.set(response.developmentLink ? `${response.message} En local abre: ${response.developmentLink}` : response.message);
      setTimeout(() => this.recoveryMessage.set(''), 8000);
    }, error: err => this.error.set(err.error?.message || 'No fue posible solicitar la recuperación.') });
  }
  readResetLink() {
    if (location.pathname !== '/reset-password') return;
    const params = new URLSearchParams(location.search);
    this.resetForm.set({ email: params.get('email') || '', token: params.get('token') || '', password: '' }); this.resetOpen.set(true);
  }
  resetPassword() { this.api.request<{ message: string }>('/auth/reset-password', 'post', this.resetForm()).subscribe({ next: response => { this.message.set(response.message); this.resetOpen.set(false); this.navigate('/login'); }, error: err => this.error.set(err.error?.message || 'No se pudo actualizar la contraseña.') }); }
  readPaymentReturn() {
    const params = new URLSearchParams(location.search); const sessionId = params.get('session_id');
    if (params.get('payment') === 'cancel') { this.message.set('El pago fue cancelado; tu bolsa sigue intacta.'); history.replaceState(null, '', location.pathname); }
    if (params.get('payment') === 'success' && sessionId) this.api.request<{ message: string }>(`/payments/verify/${sessionId}`, 'get').subscribe({ next: response => { this.cart.clear(); this.message.set(response.message); this.loadProducts(); history.replaceState(null, '', location.pathname); }, error: err => this.error.set(err.error?.message || 'No fue posible confirmar el pago.') });
  }
  checkout() {
    if (!this.auth.user()) return this.openAuth('login');
    this.api.request<{ url: string }>('/payments/checkout', 'post', { items: this.cart.items().map(item => ({ productId: item.product.id, quantity: item.quantity })) }).subscribe({ next: response => location.assign(response.url), error: err => this.error.set(err.error?.message || 'No fue posible iniciar el pago.') });
  }
  openAdmin(product?: Product) {
    if (!this.isAdmin()) return;
    this.productForm.set(product ? { id: product.id, name: product.name, description: product.description, price: product.price, stock: product.stock, categoryId: product.categoryId, imageUrl: product.imageUrl } : { id: 0, name: '', description: '', price: 0, stock: 0, categoryId: this.categories()[0]?.id || 0, imageUrl: '' });
    this.adminOpen.set(true);
  }
  openDashboard() {
    if (!this.isAdmin()) return;
    this.navigate('/admin');
  }
  loadDashboard() {
    if (!this.isAdmin()) { this.navigate('/login'); return; }
    this.api.request<{ inventory: { products: number; units: number; lowStock: number }; sales: { orders: number; revenue: number }; recentOrders: { id: number; customer: string; total: number; createdAt: string }[] }>('/admin/dashboard', 'get').subscribe({ next: data => this.dashboard.set(data), error: err => this.error.set(err.error?.message || 'No se pudo cargar el tablero.') });
    this.api.request<Product[]>('/admin/products', 'get').subscribe({ next: data => this.adminProducts.set(data) });
    this.api.request<AdminUser[]>('/admin/users', 'get').subscribe({ next: data => this.adminUsers.set(data) });
  }
  saveProduct() {
    const value = this.productForm(); const path = value.id ? `/admin/products/${value.id}` : '/admin/products'; const method = value.id ? 'put' : 'post';
    this.api.request<{ message: string }>(path, method, value).subscribe({ next: response => { this.adminOpen.set(false); this.message.set(response.message); this.loadProducts(); this.loadDashboard(); }, error: err => this.error.set(err.error?.message || 'Revisa el formulario de producto.') });
  }
  searchImages() { this.api.imageSearch(this.imageQuery()).subscribe({ next: response => this.imageResults.set(response.images), error: err => this.error.set(err.error?.message || 'No se pudieron buscar imágenes.') }); }
  chooseImage(url: string) { this.setProduct('imageUrl', url); }
  deleteProduct(product: Product) {
    if (!confirm(`¿Eliminar ${product.name} del catálogo?`)) return;
    this.api.request<{ message: string }>(`/admin/products/${product.id}`, 'delete').subscribe({ next: response => { this.message.set(response.message); this.loadProducts(); this.loadDashboard(); }, error: err => this.error.set(err.error?.message || 'No se pudo eliminar el producto.') });
  }
  deleteUser(user: AdminUser) {
    if (!confirm(`¿Eliminar la cuenta de ${user.name}? También se eliminarán sus pedidos.`)) return;
    this.api.request<{ message: string }>(`/admin/users/${user.id}`, 'delete').subscribe({
      next: response => { this.message.set(response.message); this.loadDashboard(); },
      error: err => this.error.set(err.error?.message || 'No se pudo eliminar el usuario.')
    });
  }
  logout() { this.auth.logout(); this.cart.clear(); this.message.set('Sesión cerrada.'); }
}
