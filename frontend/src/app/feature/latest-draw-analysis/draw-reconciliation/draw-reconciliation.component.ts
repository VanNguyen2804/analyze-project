import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { DrawEvaluation, ModelComparison } from '../../../core/models/draw-report.model';

@Component({
  selector: 'app-draw-reconciliation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe],
  templateUrl: './draw-reconciliation.component.html',
  styleUrl: './draw-reconciliation.component.css',
})
export class DrawReconciliationComponent {
  readonly evaluation = input<DrawEvaluation[]>([]);
  readonly comparisons = input<ModelComparison[]>([]);

  drawHits(rate: number | null, evaluatedDraws: number): string {
    if (rate == null || evaluatedDraws <= 0) return 'Chưa đủ dữ liệu';
    const hits = Math.round((rate * evaluatedDraws) / 100);
    return `${hits}/${evaluatedDraws} kỳ`;
  }
}
