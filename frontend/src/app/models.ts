export type Role = 'ADMIN' | 'CLIENT';

export interface User { id: number; name: string; email: string; role: Role; }
export interface AdminUser extends User { phone?: string | null; createdAt: string; }
export interface Category { id: number; name: string; }
export interface Product {
  id: number; name: string; description: string; price: number; stock: number;
  imageUrl: string; categoryId: number; category: string; active?: boolean;
}
export interface CartItem { product: Product; quantity: number; }
