import { useEffect, useState } from 'react';
import { Clock, Sparkles } from 'lucide-react';
import { supabase } from './lib/supabase';

type Campaign = { id: string; name: string; description: string; discount_percent: number; ends_at: string; banner_image_url: string | null };

function remaining(end: string, now: number) {
  const milliseconds = Math.max(0, new Date(end).getTime() - now);
  const totalSeconds = Math.floor(milliseconds / 1000);
  return { days: Math.floor(totalSeconds / 86400), hours: Math.floor(totalSeconds % 86400 / 3600), minutes: Math.floor(totalSeconds % 3600 / 60), seconds: totalSeconds % 60 };
}

export default function PromotionBanner() {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;
    const load = async () => {
      const { data, error } = await client.from('promotion_campaigns')
        .select('id,name,description,discount_percent,ends_at,banner_image_url')
        .eq('is_active', true).lte('starts_at', new Date().toISOString())
        .gt('ends_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (active) setCampaign(error ? null : data as Campaign | null);
    };
    void load();
    const refresh = window.setInterval(() => void load(), 60_000);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { active = false; window.clearInterval(refresh); window.clearInterval(clock); };
  }, []);

  if (!campaign || now === 0) return null;
  const time = remaining(campaign.ends_at, now);
  if (time.days + time.hours + time.minutes + time.seconds === 0) return null;
  return <section className="promotion-banner" aria-label={campaign.name} style={campaign.banner_image_url ? { backgroundImage: `linear-gradient(90deg,rgba(47,13,29,.91),rgba(47,13,29,.55)),url("${campaign.banner_image_url}")` } : undefined}>
    <div className="promotion-copy"><p className="promotion-eyebrow"><Sparkles size={14}/> LIMITED-TIME BEAUTY EVENT</p><h2>{campaign.name}</h2><p>{campaign.description || `Enjoy ${campaign.discount_percent}% off storewide while the promotion lasts.`}</p></div>
    <div className="promotion-timer"><span><Clock size={14}/> OFFER ENDS IN</span><div className="promotion-time-units">{[{ value: time.days, label: 'Days' }, { value: time.hours, label: 'Hours' }, { value: time.minutes, label: 'Minutes' }, { value: time.seconds, label: 'Seconds' }].map((unit) => <div key={unit.label}><strong>{String(unit.value).padStart(2, '0')}</strong><small>{unit.label}</small></div>)}</div></div>
  </section>;
}
