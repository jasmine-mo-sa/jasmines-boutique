export const catalog = {
  1: { name: 'The Noor Abaya', detail: 'Soft drape · Olive', price: 118, image: 'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=900&q=82' },
  2: { name: 'Everyday Jersey Hijab', detail: 'Modal blend · Sand', price: 28, image: 'https://images.unsplash.com/photo-1584187838781-5d19a10c6e6f?auto=format&fit=crop&w=900&q=82' },
  3: { name: 'The Layla Dress', detail: 'Cotton voile · Rose', price: 96, image: 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=900&q=82' },
  4: { name: 'Linen Blend Thobe', detail: 'Lightweight linen · Stone', price: 112, category: 'Men', image: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=900&q=82' },
  5: { name: 'Friday Knit Set', detail: 'Two-piece · Oat', price: 89, category: 'Men', image: 'https://images.unsplash.com/photo-1617137968427-85924c800a22?auto=format&fit=crop&w=900&q=82' },
  6: { name: 'Little Star Kaftan', detail: 'Playful cotton · Sage', price: 54, category: 'Children', image: 'https://images.unsplash.com/photo-1503919005314-30d93d07d823?auto=format&fit=crop&w=900&q=82' },
  7: { name: 'Sunday Best Set', detail: 'Soft cotton · Blush', price: 62, category: 'Children', image: 'https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?auto=format&fit=crop&w=900&q=82' },
  8: { name: 'The Woven Prayer Set', detail: 'Three-piece set · Cream', price: 76, image: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=900&q=82' }
};

export function getCheckoutItems(input) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 30) throw new Error('Your bag is empty or contains too many items.');
  const quantities = new Map();
  for (const item of input) {
    const id = Number(item.id);
    const quantity = Number(item.quantity);
    if (!catalog[id] || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) throw new Error('One of the items in your bag is invalid.');
    quantities.set(id, (quantities.get(id) || 0) + quantity);
    if (quantities.get(id) > 10) throw new Error('You can add up to 10 of each item per order.');
  }
  return [...quantities].map(([id, quantity]) => ({ ...catalog[id], id, quantity }));
}
