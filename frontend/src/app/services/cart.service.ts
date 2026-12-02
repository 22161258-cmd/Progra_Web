import { Injectable, computed, signal } from '@angular/core';
import { CartItem, Product } from '../models';

@Injectable({ providedIn: 'root' })
export class CartService {
  readonly items = signal<CartItem[]>(this.read());
  readonly count = computed(() => this.items().reduce((total, item) => total + item.quantity, 0));
  readonly total = computed(() => this.items().reduce((total, item) => total + item.product.price * item.quantity, 0));
  add(product: Product, quantity = 1) {
    const current = this.items(); const found = current.find(item => item.product.id === product.id);
    if (found) this.items.set(current.map(item => item.product.id === product.id ? { ...item, quantity: Math.min(item.quantity + quantity, product.stock) } : item));
    else this.items.set([...current, { product, quantity: Math.min(quantity, product.stock) }]);
    this.persist();
  }
  change(productId: number, quantity: number) { this.items.set(this.items().map(item => item.product.id === productId ? { ...item, quantity: Math.max(1, Math.min(quantity, item.product.stock)) } : item)); this.persist(); }
  remove(productId: number) { this.items.set(this.items().filter(item => item.product.id !== productId)); this.persist(); }
  clear() { this.items.set([]); this.persist(); }
  private persist() { localStorage.setItem('joyeria_cart', JSON.stringify(this.items())); }
  private read(): CartItem[] { try { return JSON.parse(localStorage.getItem('joyeria_cart') || '[]'); } catch { return []; } }
}
