import { AfterViewChecked, Component, ElementRef, Inject, OnInit, ViewChild } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AsyncPipe, CommonModule } from '@angular/common';
import { SheetService } from '../../services/sheet-service';

interface MonthlyIncomeSummary {
  monthKey: string;
  label: string;
  actualIncome: number;
  discountedIncome: number;
}

interface PaymentIncomeSummary {
  paymentType: string;
  amount: number;
}

interface IncomePulseBar {
  key: string;
  label: string;
  amount: number;
}

@Component({
  selector: 'app-bussiness-history',
  imports: [AsyncPipe, CommonModule],
  templateUrl: './bussiness-history.html',
})
export class BussinessHistory implements OnInit, AfterViewChecked {
  monthlyIncome$ = new BehaviorSubject<MonthlyIncomeSummary[]>([]);
  incomePulseBars$ = new BehaviorSubject<IncomePulseBar[]>([]);
  private readonly breakdownPaymentTypes = ['Cash', 'Venmo', 'Zelle', 'Apple Pay', 'Free'];
  paymentIncome$ = new BehaviorSubject<PaymentIncomeSummary[]>(
    this.breakdownPaymentTypes.map((paymentType) => ({ paymentType, amount: 0 }))
  );
  readonly months = Array.from({ length: 12 }, (_, index) => ({
    value: index + 1,
    label: new Date(2000, index).toLocaleString('en-US', { month: 'long' }),
  }));
  periodType: 'month' | 'quarter' | 'year' = 'month';
  selectedMonth = new Date().getMonth() + 1;
  selectedQuarter = Math.floor(new Date().getMonth() / 3) + 1;
  selectedYear = new Date().getFullYear();
  availableYears = [this.selectedYear];
  @ViewChild('incomeChartScroll') private incomeChartScroll?: ElementRef<HTMLDivElement>;
  private historyRows: any[][] = [];
  private incomeRanks = new Map<string, number>();
  maxPulseIncome = 0;
  private shouldScrollChartToEnd = true;

  constructor(@Inject(SheetService) private sheetService: SheetService) {}

  ngOnInit() {
    this.sheetService.consolidateData();

    this.sheetService.historyDataSubject.subscribe((rows) => {
      this.historyRows = rows || [];
      const monthlyIncome = this.buildMonthlyIncome(this.historyRows);
      this.monthlyIncome$.next(monthlyIncome);
      this.availableYears = Array.from(
        new Set(this.historyRows.map((row) => this.getRowDate(row?.[8])?.getFullYear()).filter((year): year is number => year !== undefined))
      ).sort((a, b) => b - a);
      if (this.availableYears.length && !this.availableYears.includes(this.selectedYear)) {
        this.selectedYear = this.availableYears[0];
      }
      this.updateIncomeView();
    });
  }

  ngAfterViewChecked(): void {
    if (!this.shouldScrollChartToEnd || !this.incomeChartScroll) return;

    const chart = this.incomeChartScroll.nativeElement;
    chart.scrollLeft = chart.scrollWidth;
    this.shouldScrollChartToEnd = false;
  }

  incomeRank(monthKey: string): number | null {
    return this.incomeRanks.get(monthKey) ?? null;
  }

  trackByIncomePulseBar(_index: number, bar: IncomePulseBar): string {
    return bar.key;
  }

  get incomePulseTotal(): number {
    return this.incomePulseBars$.value.reduce((total, bar) => total + bar.amount, 0);
  }

  get selectedPeriodCollectedIncome(): number {
    return this.paymentIncome$.value
      .filter((item) => item.paymentType.toLowerCase() !== 'free')
      .reduce((total, item) => total + item.amount, 0);
  }

  onPeriodTypeChange(periodType: 'month' | 'quarter' | 'year'): void {
    this.periodType = periodType;
    if (periodType === 'quarter') {
      this.selectedQuarter = Math.floor((this.selectedMonth - 1) / 3) + 1;
    }
    this.shouldScrollChartToEnd = true;
    this.updateIncomeView();
  }

  selectIncomePulseBar(key: string): void {
    if (this.periodType === 'month') {
      const monthMatch = key.match(/^(\d{4})-(\d{2})$/);
      if (!monthMatch) return;
      this.selectedYear = Number(monthMatch[1]);
      this.selectedMonth = Number(monthMatch[2]);
    } else if (this.periodType === 'quarter') {
      const quarterMatch = key.match(/^(\d{4})-Q([1-4])$/);
      if (!quarterMatch) return;
      this.selectedYear = Number(quarterMatch[1]);
      this.selectedQuarter = Number(quarterMatch[2]);
    } else if (/^\d{4}$/.test(key)) {
      this.selectedYear = Number(key);
    }

    this.updateIncomeView();
  }

  isSelectedIncomePulseBar(key: string): boolean {
    if (this.periodType === 'month') {
      return key === `${this.selectedYear}-${String(this.selectedMonth).padStart(2, '0')}`;
    }
    if (this.periodType === 'quarter') {
      return key === `${this.selectedYear}-Q${this.selectedQuarter}`;
    }
    return key === String(this.selectedYear);
  }

  updateIncomeView(): void {
    this.updateIncomePulse();
    this.updatePaymentIncome();
  }

  private updateIncomePulse(): void {
    const monthlyIncome = this.monthlyIncome$.value;
    const monthlyAmounts = new Map(monthlyIncome.map((month) => [month.monthKey, month.discountedIncome]));
    let bars: IncomePulseBar[] = [];

    if (monthlyIncome.length) {
      const monthKeys = monthlyIncome.map((month) => month.monthKey).sort();
      const firstRecordedMonth = this.toMonthStart(monthKeys[0]);
      const lastRecordedMonth = this.toMonthStart(monthKeys[monthKeys.length - 1]);
      const currentMonth = new Date();
      currentMonth.setDate(1);
      const endMonth = currentMonth > lastRecordedMonth ? currentMonth : lastRecordedMonth;

      if (this.periodType === 'month') {
        const month = new Date(firstRecordedMonth);
        while (month <= endMonth) {
          const key = this.toMonthKey(month);
          const shortMonth = month.toLocaleString('en-US', { month: 'short' });
          const shortYear = String(month.getFullYear()).slice(-2);
          bars.push({ key, label: `${shortMonth} '${shortYear}`, amount: monthlyAmounts.get(key) ?? 0 });
          month.setMonth(month.getMonth() + 1);
        }
      } else if (this.periodType === 'quarter') {
        const quarter = new Date(firstRecordedMonth);
        quarter.setMonth(Math.floor(quarter.getMonth() / 3) * 3);
        const lastQuarter = new Date(endMonth);
        lastQuarter.setMonth(Math.floor(lastQuarter.getMonth() / 3) * 3);

        while (quarter <= lastQuarter) {
          const year = quarter.getFullYear();
          const quarterNumber = Math.floor(quarter.getMonth() / 3) + 1;
          const key = `${year}-Q${quarterNumber}`;
          const amount = monthlyIncome
            .filter((item) => item.monthKey.startsWith(`${year}-`))
            .filter((item) => Math.floor((Number(item.monthKey.slice(5, 7)) - 1) / 3) + 1 === quarterNumber)
            .reduce((total, item) => total + item.discountedIncome, 0);
          bars.push({ key, label: `Q${quarterNumber} '${String(year).slice(-2)}`, amount });
          quarter.setMonth(quarter.getMonth() + 3);
        }
      } else {
        for (let year = firstRecordedMonth.getFullYear(); year <= endMonth.getFullYear(); year++) {
          const amount = monthlyIncome
            .filter((item) => item.monthKey.startsWith(`${year}-`))
            .reduce((total, item) => total + item.discountedIncome, 0);
          bars.push({ key: String(year), label: String(year), amount });
        }
      }
    }

    this.incomePulseBars$.next(bars);
    this.maxPulseIncome = Math.max(0, ...bars.map((bar) => bar.amount));
    this.incomeRanks = new Map(
      [...bars]
        .sort((first, second) => second.amount - first.amount)
        .slice(0, 3)
        .map((bar, index) => [bar.key, index + 1])
    );
  }

  private updatePaymentIncome(): void {
    const amounts = new Map(this.breakdownPaymentTypes.map((paymentType) => [paymentType, 0]));

    for (const row of this.historyRows) {
      const date = this.getRowDate(row?.[8]);
      if (!date || date.getFullYear() !== Number(this.selectedYear)) continue;
      if (this.periodType === 'month' && date.getMonth() + 1 !== Number(this.selectedMonth)) continue;
      if (this.periodType === 'quarter' && Math.floor(date.getMonth() / 3) + 1 !== Number(this.selectedQuarter)) continue;

      const paymentType = (row?.[7] ?? '').toString().trim();
      if (!paymentType || paymentType.toLowerCase() === 'unpaid') continue;

      const knownPaymentType = this.breakdownPaymentTypes.find(
        (knownType) => knownType.toLowerCase() === paymentType.toLowerCase()
      );
      const normalizedPaymentType = knownPaymentType ?? paymentType;
      amounts.set(
        normalizedPaymentType,
        (amounts.get(normalizedPaymentType) ?? 0) +
          this.parseAmount(normalizedPaymentType === 'Free' ? row?.[5] : row?.[6])
      );
    }

    this.paymentIncome$.next(
      Array.from(amounts.entries())
        .map(([paymentType, amount]) => ({ paymentType, amount }))
    );
  }

  barHeight(income: number): number {
    if (this.maxPulseIncome <= 0 || income <= 0) return 0;
    return Math.max(5, Math.round((income / this.maxPulseIncome) * 100));
  }

  private buildMonthlyIncome(rows: any[]): MonthlyIncomeSummary[] {
    const grouped = new Map<string, MonthlyIncomeSummary>();

    rows.forEach((row: any[]) => {
      const date = this.getRowDate(row?.[8]);
      if (!date) return;

      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const shortMonth = date.toLocaleString('en-US', { month: 'short' });
      const shortYear = String(date.getFullYear()).slice(-2);
      const label = `${shortMonth} '${shortYear}`;

      const current = grouped.get(monthKey) ?? {
        monthKey,
        label,
        actualIncome: 0,
        discountedIncome: 0,
      };

      current.actualIncome += this.parseAmount(row?.[5]);
      current.discountedIncome += this.parseAmount(row?.[6]);
      grouped.set(monthKey, current);
    });

    return Array.from(grouped.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }

  private toMonthStart(monthKey: string): Date {
    const [year, month] = monthKey.split('-').map(Number);
    return new Date(year, month - 1, 1);
  }

  private toMonthKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  private parseAmount(value: any): number {
    const clean = (value ?? '').toString().replace(/[$,]/g, '').trim();
    const parsed = Number(clean);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private getRowDate(value: unknown): Date | null {
    const raw = (value ?? '').toString().trim();
    if (!raw) return null;

    const slashDate = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (slashDate) {
      const date = new Date(Number(slashDate[3]), Number(slashDate[1]) - 1, Number(slashDate[2]));
      return Number.isNaN(date.getTime()) ? null : date;
    }

    const isoDate = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDate) {
      const date = new Date(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]));
      return Number.isNaN(date.getTime()) ? null : date;
    }

    const date = new Date(raw);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(value);
  }

  paymentIcon(paymentType: string): string {
    switch (paymentType.trim().toLowerCase()) {
      case 'cash': return 'payments';
      case 'venmo': return 'account_balance_wallet';
      case 'zelle': return 'account_balance';
      case 'apple pay': return 'phone_iphone';
      case 'free': return 'redeem';
      default: return 'payments';
    }
  }

  paymentIconClass(paymentType: string): string {
    switch (paymentType.trim().toLowerCase()) {
      case 'venmo': return 'bg-blue-100 text-blue-800';
      case 'cash': return 'bg-green-100 text-green-800';
      case 'zelle': return 'bg-purple-100 text-purple-800';
      case 'apple pay': return 'bg-black text-white';
      case 'free': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  }
}
