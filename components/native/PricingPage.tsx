'use client';

import { useState } from 'react';
import type { NativeRouteProps } from './registry';
import type { PageContent } from '@/lib/content';
import { AccountArea } from '@/components/AccountArea';
import { ShipsitePlanAction } from '@/components/ShipsitePlanAction';
import { Paywall } from '@/components/Paywall';

const PAY = '/api/pay/checkout?plan=';

function price(id: string, period: 'month' | 'year', plans: Record<string, { price: { month: string; year: string }; firstMonth?: { month?: string; year?: string } }> ) {
  const p = plans[id];
  if (!p) return '';
  return '$' + (period === 'year' ? p.price.year : p.price.month);
}

/** The pricing page's own copy lives in content/pricing.json; never re-typed here. */
export function PricingPage({ content }: NativeRouteProps) {
  const [billing, setBilling] = useState<'month' | 'year'>('month');
  const pricing = content.pricing ?? ({} as NonNullable<PageContent['pricing']>);
  const rawPlans = (pricing.plans ?? {}) as NonNullable<NonNullable<PageContent['pricing']>['plans']>;
  const plans = (rawPlans as unknown as Record<string, unknown>).plans as
    | Record<string, { price: { month: string; year: string }; firstMonth?: { month?: string; year?: string } }>
    | undefined;
  const tiers = (rawPlans as unknown as { tiers?: Array<{ id: string; monthly: number; annual: number; monthly_first?: number; name?: string }> }).tiers;
  const faq = content.faqs?.pricing ?? [];
  const annual = billing === 'year';

  // The monthly set and the annual set are both in the page's HTML; the toggle
  // only switches which set shows.
  const set = tiers ? (annual
    ? tiers.map(t => ({ id: `${t.id}-year`, base: t.id, label: t.name || t.id, price: `$${t.annual}`, per: 'per year', intro: '', save: '' }))
    : tiers.map(t => ({ id: t.id, base: t.id, label: t.name || t.id, price: `$${t.monthly}`, per: 'per month', intro: '', save: '' })))
    : (annual
      ? (['batch-year', 'studio-year'] as const).map(id => ({ id, base: id.replace(/-year$/, ''), label: id.replace(/-year$/, ''), price: price(id, 'year', plans || {}), per: 'per year', intro: '', save: '' }))
      : (['batch', 'studio'] as const).map(id => ({ id, base: id, label: id, price: price(id, 'month', plans || {}), per: 'per month', intro: '', save: '' })));

  return (
    <section className="ss-pricing">
      <header className="ss-pricing-head">
        <p className="ss-eyebrow">{pricing.kicker ?? 'Plans'}</p>
        <h1 className="ss-page-title">{pricing.title ?? 'Pricing'}</h1>
        <p className="ss-pricing-lede">{pricing.lede ?? ''}</p>
        <div className="ss-billing" role="group" aria-label="Billing period">
          <button type="button" className={!annual ? 'is-on' : ''} aria-pressed={!annual} onClick={() => setBilling('month')}>Monthly</button>
          <button type="button" className={annual ? 'is-on' : ''} aria-pressed={annual} onClick={() => setBilling('year')}>Annual</button>
        </div>
      </header>

      <div className="ss-plans-wrap">
        <ul className="ss-plans" data-billing={billing}>
          {set.map((t, i) => (
            <li className={'ss-plan' + (i === 1 ? ' ss-plan-recommended' : '')} key={t.id} data-product={t.id}>
              <h2 className="ss-plan-name">{t.label}</h2>
              <p className="ss-plan-price"><strong className="ss-price">{t.price}</strong> <span className="ss-period">{t.per}</span></p>
              {t.intro ? <p className="ss-plan-intro">{t.intro}</p> : null}
              {t.save ? <p className="ss-plan-save">{t.save}</p> : null}
              <a className="ss-plan-action" href={PAY + t.id} data-shipsite-checkout data-product={t.id}>
                Get {t.label}
              </a>
              <ul className="ss-plan-points">
                {Array.isArray((rawPlans as unknown as { includes?: Record<string, string[]> }).includes?.[t.base]) &&
                  (rawPlans as unknown as { includes?: Record<string, string[]> }).includes![t.base].map((line: string) => <li key={line}>{line}</li>)}
              </ul>
            </li>
          ))}
        </ul>
      </div>

      <div className="ss-signin">
        <h2 className="ss-section-title">Sign in</h2>
        <p className="ss-section-lede">{content.pricing?.signInLede ?? 'Sign in with Google to keep your plan with your account.'}</p>
        <AccountArea />
      </div>

      {Array.isArray(content.comparison) && content.comparison.length > 0 && (
        <div className="ss-scroll">
          <table className="ss-table">
            <thead><tr><th scope="col">Plan</th><th scope="col">Price</th><th scope="col">Period</th></tr></thead>
            <tbody>
              {content.comparison.map((row: { plan?: string; price?: string; period?: string }, i: number) => (
                <tr key={i}><th scope="row">{row.plan ?? ''}</th><td>{row.price ?? ''}</td><td>{row.period ?? ''}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section className="ss-faq" id="faq">
        <h2 className="ss-section-title">Billing FAQ</h2>
        {faq.map((item: { question: string; answer: string }) => (
          <details key={item.question}>
            <summary>{item.question}</summary>
            <p>{item.answer}</p>
          </details>
        ))}
      </section>

      <Paywall />
    </section>
  );
}

export default PricingPage;
