import { localizeActivityItem } from './activity-localizer';

describe('localizeActivityItem', () => {
  const fakeFormat = (usd: number): string => `MX$${(usd * 20).toFixed(0)} MXN`;

  it('translates FinOps radar activity and converts USD mentions to active currency in English', () => {
    const localized = localizeActivityItem(
      {
        id: '1',
        action: 'Análisis FinOps ejecutado (FIN-1234)',
        detail: '300 registros procesados • Fuga detectada $1200 USD',
        date: '2026-12-13 12:00',
        device: 'Motor FinOps',
      },
      'en',
      fakeFormat,
    );

    expect(localized.action).toBe('FinOps analysis executed (FIN-1234)');
    expect(localized.detail).toBe('300 records processed • Leak detected MX$24000 MXN');
    expect(localized.device).toBe('FinOps Engine');
  });

  it('translates budget allocation, finding remediation, and user actions cleanly', () => {
    const alloc = localizeActivityItem(
      {
        id: '2',
        action: 'Crédito / asignación agregada',
        detail: 'Bedrock Credits (+$500 USD)',
        date: '2026-12-13 12:05',
        device: 'Presupuesto Cloud',
      },
      'en',
      fakeFormat,
    );
    expect(alloc.action).toBe('Credit / allocation added');
    expect(alloc.detail).toBe('Bedrock Credits (+MX$10000 MXN)');
    expect(alloc.device).toBe('Cloud Budget');

    const remediation = localizeActivityItem(
      {
        id: '3',
        action: 'Remediación hallazgo #2',
        detail: 'Análisis FIN-1234 actualizado a estado RESUELTO',
        date: '2026-12-13 12:10',
        device: 'Radar FinOps',
      },
      'es',
      fakeFormat,
    );
    expect(remediation.detail).toBe('Análisis FIN-1234 actualizado a estado Resuelto');
  });
});
