import { Injectable, signal } from '@angular/core';
import { ApiService } from './api.service';
import { User } from '../models';
import { tap } from 'rxjs';

interface AuthResponse { message: string; token: string; user: User; }

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user = signal<User | null>(this.readUser());
  constructor(private api: ApiService) {}

  login(data: { email: string; password: string }) { return this.api.request<AuthResponse>('/auth/login', 'post', data).pipe(tap(response => this.save(response))); }
  register(data: { name: string; email: string; phone: string; password: string }) { return this.api.request<AuthResponse>('/auth/register', 'post', data).pipe(tap(response => this.save(response))); }
  logout() { localStorage.removeItem('joyeria_token'); localStorage.removeItem('joyeria_user'); this.user.set(null); }
  private save(response: AuthResponse) { localStorage.setItem('joyeria_token', response.token); localStorage.setItem('joyeria_user', JSON.stringify(response.user)); this.user.set(response.user); }
  private readUser(): User | null { try { return JSON.parse(localStorage.getItem('joyeria_user') || 'null'); } catch { return null; } }
}
