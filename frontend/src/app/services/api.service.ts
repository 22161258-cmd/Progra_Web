import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Category, Product } from '../models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly baseUrl = ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? 'http://localhost:3000/api'
    : 'https://joyeria-ito-api.onrender.com/api';
  constructor(private http: HttpClient) {}

  categories(): Observable<Category[]> { return this.http.get<Category[]>(`${this.baseUrl}/categories`); }
  products(search = '', category = ''): Observable<Product[]> {
    return this.http.get<Product[]>(`${this.baseUrl}/products`, { params: { search, category } });
  }
  imageSearch(query: string): Observable<{ images: { id: string; url: string; alt: string }[] }> {
    return this.http.get<{ images: { id: string; url: string; alt: string }[] }>(`${this.baseUrl}/images/search`, { params: { query } });
  }
  request<T>(path: string, method: 'get' | 'post' | 'put' | 'delete', body?: unknown): Observable<T> {
    return this.http.request<T>(method, `${this.baseUrl}${path}`, body === undefined ? {} : { body });
  }
}
