import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, forkJoin, from } from 'rxjs';
import { dashboardData, historyData } from '../interface/data-interface';

@Injectable({
  providedIn: 'root'
})
export class SheetService {

  private sheetId = '1cl46y3814vtH_pioiqJrIqv0v2mQmdIxOKt_B7Cixu8';
  private apiKey = 'AIzaSyAUa8sDxU-_ThANMSlDf5Fc6IGlm470GPo';
  private allData = encodeURIComponent("'Current Year Revenue/Expense'!A:Z");

  private stringListRange = encodeURIComponent("'StaticInfo'!A:Z");
  private discountListRange = encodeURIComponent("'Discount List'!A:C");

  private expenseDataRange = encodeURIComponent("'All Time Expense'!A:Z");
  private readonly paymentTypes = ['Unpaid', 'Cash', 'Venmo', 'Zelle', 'Apple Pay', 'Free'];
  private discountList: Record<string, { price: string; stringSource: 'customer' | 'mine' }> = {};

  //dashboard
  private dashboardData$ = new BehaviorSubject<dashboardData | any>([]);
  readonly dashboardDataSubject = this.dashboardData$.asObservable();
  //string types
  private stringList$ = new BehaviorSubject<any>([]);
  readonly stringListSubject = this.stringList$.asObservable();
  private stringPrices: Record<string, string> = {};
  //payment types
  private paymentTypes$ = new BehaviorSubject<any>([]);
  readonly paymentTypesSubject = this.paymentTypes$.asObservable();
  //history data
  private historyData$ = new BehaviorSubject<historyData | any>([]);
  readonly historyDataSubject = this.historyData$.asObservable();

  private expenseData$ = new BehaviorSubject<historyData | any>([]);
  readonly expenseDataSubject = this.expenseData$.asObservable();

  currentMonth = new Date().getMonth();
  currentYear = new Date().getFullYear();

  // Optional write endpoint for Google Apps Script web app.
  // Deploy your Apps Script as a Web App and paste the URL here.
  appendWebAppUrl = 'https://script.google.com/macros/s/AKfycbzO5JI7XiHUka1Dlj1mdUAh-lLpQs6ze-vOCnwn-uC7dU_OXCgqJOgkFKWAkZSHJOvLlg/exec'

  constructor(private http: HttpClient) { }

  getData() {
    const url =
      `https://sheets.googleapis.com/v4/spreadsheets/${this.sheetId}/values/${this.allData}?key=${this.apiKey}`;

    return this.http.get<any>(url);
  }

  getStringList() {
    const url =
      `https://sheets.googleapis.com/v4/spreadsheets/${this.sheetId}/values/${this.stringListRange}?key=${this.apiKey}`;
    return this.http.get(url);
  }

  getStringPrice(stringType: string): string | undefined {
    return this.stringPrices[stringType];
  }

  getDiscountPrice(name: string, stringSource: 'customer' | 'mine'): string | undefined {
    const discount = this.discountList[this.normalizeDiscountName(name)];
    return discount?.stringSource === stringSource ? discount.price : undefined;
  }

  getDiscountStringSource(name: string): 'customer' | 'mine' | undefined {
    return this.discountList[this.normalizeDiscountName(name)]?.stringSource;
  }

  getDiscountList() {
    const url =
      `https://sheets.googleapis.com/v4/spreadsheets/${this.sheetId}/values/${this.discountListRange}?key=${this.apiKey}`;
    return this.http.get(url);
  }

  getExpenseData() {
    const url =
      `https://sheets.googleapis.com/v4/spreadsheets/${this.sheetId}/values/${this.expenseDataRange}?key=${this.apiKey}`;
    return this.http.get(url);
  }

  appendRow(values: any[]) {
    const directUrl = this.appendWebAppUrl;
    console.log('appendRow: Sending to', directUrl, { action: 'create', values });

    const nativeFetchPromise = fetch(directUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain'
      },
      body: JSON.stringify({ action: 'create', values })
    })
      .then((response) => {
        console.log('appendRow: Response received', response);
        return 'Data dispatched!';
      })
      .catch((err) => {
        console.error('appendRow: Fetch error', err);
        throw err;
      });

    return from(nativeFetchPromise);
  }

  /**
   * Update an existing row in the sheet.
   * Sends the ID value (from column 14) to the backend.
   */
  updateRow(id: number, values: any[]) {
    const directUrl = this.appendWebAppUrl;
    console.log('updateRow: Sending to', directUrl, { action: 'update', id, values });

    const nativeFetchPromise = fetch(directUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain'
      },
      body: JSON.stringify({ action: 'update', id, values })
    })
      .then((response) => {
        console.log('updateRow: Response received', response);
        return 'Update dispatched!';
      })
      .catch((err) => {
        console.error('updateRow: Fetch error', err);
        throw err;
      });

    return from(nativeFetchPromise);
  }

  bulkUpdatePayment(ids: number[], payment: string) {
    const directUrl = this.appendWebAppUrl;
    console.log('bulkUpdatePayment: Sending to', directUrl, { action: 'bulkUpdatePayment', ids, payment });

    const nativeFetchPromise = fetch(directUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain'
      },
      body: JSON.stringify({ action: 'bulkUpdatePayment', ids, payment })
    })
      .then((response) => {
        console.log('bulkUpdatePayment: Response received', response);
        return 'Bulk payment update dispatched!';
      })
      .catch((err) => {
        console.error('bulkUpdatePayment: Fetch error', err);
        throw err;
      });

    return from(nativeFetchPromise);
  }

  updateStatus(rowNumber: number, status: string) {
    const directUrl = this.appendWebAppUrl;

    const nativeFetchPromise = fetch(directUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain'
      },
      body: JSON.stringify({
        action: 'updateStatus',
        rowNumber,
        status
      })
    }).then(() => 'Status update dispatched!');

    return from(nativeFetchPromise);
  }

  consolidateData() {
    const revenueRequest = this.getData();
    const stringRequest = this.getStringList();
    const discountRequest = this.getDiscountList();
    const expenseRequest = this.getExpenseData();

    forkJoin<{
      revenue: any;
      strings: any;
      discounts: any;
      expenses: any;
    }>({
      revenue: revenueRequest,
      strings: stringRequest,
      discounts: discountRequest,
      expenses: expenseRequest,
    }).subscribe(({ revenue, strings, discounts, expenses }) => {
      const values = (revenue as any)?.values || [];
      const stringValues = (strings as any)?.values || [];
      const discountValues = (discounts as any)?.values || [];
      const expenseValues = (expenses as any)?.values || [];
      this.stringPrices = this.extractStringPrices(stringValues);
      this.discountList = this.extractDiscountList(discountValues);

      const totalRevenue = this.sumColumn(values, 6);
      const actualRevenue = this.sumColumn(values, 5);
      const expenseTotal = Number(this.cleanCurrency(expenseValues[1]?.[5] ?? '0')) || 0;

      const dashboardInfo: dashboardData = {
        monthlyData: this.calculateMonthlyData(values),
        totalRevenue,
        actualRevenue,
        totalexpense: expenseTotal,
        netProfit: totalRevenue - expenseTotal,
        totalJobs: this.calcualteTotalJobs(values),
      };

      this.dashboardData$.next(dashboardInfo);
      this.historyData$.next(this.getHistoryData(values));
      this.stringList$.next(this.extractStringList({ values: stringValues }));
      this.paymentTypes$.next(this.paymentTypes);
      this.expenseData$.next(this.getHistoryData(expenseValues));
    });
  }

  getHistoryData(data: any) {
    if (!Array.isArray(data)) {
      return [];
    }

    const out: any[] = [];
    for (let i = 2; i < data.length; i++) {
      const row = data[i];
      if ((row?.[1] ?? '').toString().trim() !== '') {
        out.push(Array.isArray(row) ? [...row] : [row]);
      }
    }
    return out.reverse();
  }

  calcualteTotalJobs(data: any) {
    let totalJobs = 0;
    for (let i = 1; i < data.length; i++) {
      if ((data[i][1] ?? '').toString().trim() !== '') {
        totalJobs++;
      }
    }
    return totalJobs;
  }

  calculateMonthlyData(data: any) {
    const totals = { totalRevenue: 0, serviceRevenue: 0 };
    for (let i = 2; i < data.length; i++) {
      const rawDate = data[i][8];
      if (!rawDate) continue;

      const date = new Date(rawDate);
      if (
        date.getMonth() === this.currentMonth &&
        date.getFullYear() === this.currentYear
      ) {
        const totalRaw = (data[i][5] ?? '').toString();
        const serviceRaw = (data[i][6] ?? '').toString();
        const totalVal = parseFloat(this.cleanCurrency(totalRaw)) || 0;
        const serviceVal = parseFloat(this.cleanCurrency(serviceRaw)) || 0;
        totals.totalRevenue += totalVal;
        totals.serviceRevenue += serviceVal;
      }
    }
    return totals;
  }

  private sumColumn(data: any[], columnIndex: number): number {
    let total = 0;
    for (let i = 2; i < data.length; i++) {
      const value = parseFloat(this.cleanCurrency(data[i]?.[columnIndex] ?? '0')) || 0;
      total += value;
    }
    return total;
  }

  private cleanCurrency(value: string): string {
    return value.toString().replace(/[$,]/g, '').trim();
  }

  extractStringList(response: any): string[] {
    return response.values.slice(1).map((row: any[]) => row[0]);
  }

  private extractStringPrices(values: any[][]): Record<string, string> {
    const prices: Record<string, string> = {};

    for (const row of values.slice(1)) {
      const stringType = (row?.[0] ?? '').toString().trim();
      const rawPrice = (row?.[1] ?? '').toString().replace(/[$,]/g, '').trim();
      const price = Number(rawPrice);

      if (stringType && rawPrice && Number.isFinite(price)) {
        prices[stringType] = String(price);
      }
    }

    return prices;
  }

  private extractDiscountList(
    values: any[][]
  ): Record<string, { price: string; stringSource: 'customer' | 'mine' }> {
    const discountList: Record<string, { price: string; stringSource: 'customer' | 'mine' }> = {};

    for (const row of values.slice(1)) {
      const name = this.normalizeDiscountName(row?.[0]);
      const rawAmount = (row?.[1] ?? '').toString().replace(/[$,]/g, '').trim();
      const source = this.normalizeDiscountSource(row?.[2]);
      const amount = Number(rawAmount);

      if (name && source && rawAmount && Number.isFinite(amount) && amount >= 0) {
        discountList[name] = { price: String(amount), stringSource: source };
      }
    }

    return discountList;
  }

  private normalizeDiscountName(value: unknown): string {
    return (value ?? '').toString().trim().replace(/\s+/g, ' ').toLowerCase();
  }

  private normalizeDiscountSource(value: unknown): 'customer' | 'mine' | undefined {
    const source = (value ?? '').toString().trim().replace(/\s+/g, ' ').toLowerCase();

    if (['customer', 'customer string', "customer's string"].includes(source)) {
      return 'customer';
    }

    if (['mine', 'my stock', 'my string'].includes(source)) {
      return 'mine';
    }

    return undefined;
  }

}