INSERT INTO site_config (
  id, sizes_json, frames_json, extra_figure_fee_ils, max_figures_per_image,
  business_phone, business_email, whatsapp_url, turnaround_text, updated_at
) VALUES (
  1,
  '[{"id":"small","label":"ציור קטן","dimensions":"13×18 ס״מ","priceIls":100},{"id":"large","label":"ציור גדול","dimensions":"A4","priceIls":150}]',
  '["שחור","לבן","עץ"]',
  50, 5,
  '052-646-6930', 'pencilportrait3030@gmail.com', 'https://wa.me/972526466930', '7–10 ימי עסקים',
  unixepoch()
) ON CONFLICT (id) DO NOTHING;
