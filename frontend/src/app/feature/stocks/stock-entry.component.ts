import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { StockPlanLevel, StockSnapshot } from '../../core/models/stock.model';
import { StockChartComponent } from './stock-chart.component';

@Component({
  selector: 'app-stock-entry',
  imports: [DatePipe, DecimalPipe, StockChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stock-entry.component.html',
  styleUrl: './stock-entry.component.css',
})
export class StockEntryComponent {
  readonly snapshot = input.required<StockSnapshot>();
  readonly recommendation = computed(() => this.snapshot().analysis.recommendation);
  readonly candles = computed(() => this.snapshot().data.candles.slice(-90));
  readonly confirmedData = computed(() => {
    const { data, freshness } = this.snapshot();
    return freshness === 'RECENT' && data.verified && data.priceBasis === 'RAW'
      && ['VND', 'THOUSAND_VND'].includes(data.unit);
  });
  readonly status = computed(() => {
    const signal = this.recommendation();
    if (!signal || signal.action === 'UNAVAILABLE') return 'Chưa đủ dữ liệu';
    if (!this.confirmedData()) return 'Chờ xác minh dữ liệu';
    if (signal.action === 'BUY') return 'Đủ điều kiện kỹ thuật để cân nhắc vào';
    if (signal.action === 'SELL') return 'Đứng ngoài · giá đã phá hỗ trợ';
    return 'Chờ xác nhận điểm vào';
  });
  readonly levels = computed<StockPlanLevel[]>(() => {
    const r = this.recommendation();
    if (!r || r.unit !== this.snapshot().data.unit) return [];
    const levels: StockPlanLevel[] = [];
    if (r.buyAbove !== null) levels.push({ price: r.buyAbove, title: 'Mốc xác nhận', color: '#38bdf8' });
    if (r.stopLoss !== null) levels.push({ price: r.stopLoss, title: 'Dừng lỗ giả định', color: '#fb7185' });
    if (r.takeProfit !== null) levels.push({ price: r.takeProfit, title: 'Mục tiêu tham khảo', color: '#2dd4bf' });
    return levels;
  });
}
