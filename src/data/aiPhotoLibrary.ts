// Curated Agricultural Photos Library (Tractors, Machines, Fruits, Crops, Vegetables, Farmer Avatars)
// High-availability photographic URLs with automated SVG fallback generator

export interface PhotoPreset {
  id: string;
  name: string;
  category: 'tractor' | 'machine' | 'fruit' | 'crop' | 'vegetable' | 'dairy' | 'avatar';
  url: string;
  description: string;
}

export const AI_PHOTO_LIBRARY: PhotoPreset[] = [
  // --- Tractors ---
  {
    id: 't_mahindra_575',
    name: 'Mahindra 575 DI (45 HP Tractor)',
    category: 'tractor',
    url: '/images/tractor_mahindra.jpg',
    description: 'Red heavy duty agricultural tractor in plowed farmland'
  },
  {
    id: 't_swaraj_855',
    name: 'Swaraj 855 FE (52 HP)',
    category: 'tractor',
    url: '/images/tractor_swaraj.jpg',
    description: 'High power blue Swaraj tractor ready for heavy cultivation'
  },
  {
    id: 't_johndeere_5310',
    name: 'John Deere 5310 (55 HP)',
    category: 'tractor',
    url: '/images/tractor_johndeere.jpg',
    description: 'Green John Deere tractor working in field'
  },
  {
    id: 't_kubota_mini',
    name: 'Kubota Mini Tractor (Paddy & Orchard)',
    category: 'tractor',
    url: '/images/tractor_kubota.jpg',
    description: 'Compact orchard tractor ideal for grape & sugarcane inter-cropping'
  },

  // --- Specialized Machines ---
  {
    id: 'm_jcb_3dx',
    name: 'JCB 3DX Super Eco Excavator',
    category: 'machine',
    url: '/images/jcb_excavator.jpg',
    description: 'Heavy duty yellow JCB excavator for land leveling and farm pond digging'
  },
  {
    id: 'm_drone_agras',
    name: 'DJI Agras T40 Spraying Drone',
    category: 'machine',
    url: '/images/agri_drone.jpg',
    description: 'Precision agricultural drone for rapid fertilizer and pesticide spray'
  },
  {
    id: 'm_harvester',
    name: 'Combine Harvester',
    category: 'machine',
    url: '/images/combine_harvester.jpg',
    description: 'Heavy combine harvester threshing golden wheat and paddy crops'
  },
  {
    id: 'm_tata_ace',
    name: 'Tata Ace Farm Carrier Truck',
    category: 'machine',
    url: 'https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&q=80&w=800',
    description: 'Dependable pickup tempo for transporting farm harvest to mandi'
  },

  // --- Fruits & Crops ---
  {
    id: 'c_mango_alphonso',
    name: 'Ratnagiri Alphonso Mango (हापूस आंबा)',
    category: 'fruit',
    url: '/images/alphonso_mangoes.jpg',
    description: 'Golden ripe organic Alphonso mangoes'
  },
  {
    id: 'c_pomegranate_bhagwa',
    name: 'Bhagwa Pomegranate (डाळिंब)',
    category: 'fruit',
    url: '/images/bhagwa_pomegranate.jpg',
    description: 'Fresh crimson red ruby pomegranate pearls from Solapur'
  },
  {
    id: 'c_grapes_nashik',
    name: 'Nashik Export Grapes (द्राक्षे)',
    category: 'fruit',
    url: '/images/nashik_grapes.jpg',
    description: 'Juicy sweet seedless green and black grapes'
  },
  {
    id: 'c_onion_red',
    name: 'Lasalgaon Red Onions (कांदा)',
    category: 'vegetable',
    url: '/images/red_onions.jpg',
    description: 'Prime grade dry storage red onions'
  },
  {
    id: 'c_tomato_fresh',
    name: 'Fresh Vine Tomatoes (टोमॅटो)',
    category: 'vegetable',
    url: '/images/fresh_tomatoes.jpg',
    description: 'Ripe red juicy cluster tomatoes'
  },
  {
    id: 'c_wheat_sharbati',
    name: 'Organic Sharbati Wheat (गहू)',
    category: 'crop',
    url: '/images/organic_wheat.jpg',
    description: 'Golden wheat field and freshly harvested grains'
  },
  {
    id: 'c_sugarcane_86032',
    name: 'Co 86032 Sugarcane (ऊस)',
    category: 'crop',
    url: '/images/sugarcane_crop.jpg',
    description: 'Sweet thick green sugarcane stalks'
  },
  {
    id: 'c_cotton_white',
    name: 'High-Grade Farm Cotton (कापूस)',
    category: 'crop',
    url: 'https://images.unsplash.com/photo-1606041008023-472dfb5e530f?auto=format&fit=crop&q=80&w=800',
    description: 'Pure white natural cotton bolls in harvest field'
  },
  {
    id: 'c_dairy_milk',
    name: 'Pure Desi Cow & Buffalo Milk & Ghee',
    category: 'dairy',
    url: '/images/dairy_milk_ghee.jpg',
    description: 'Fresh dairy milk in traditional steel milk can container'
  },

  // --- Farmer Avatars ---
  {
    id: 'av_farmer_1',
    name: 'Turban Farmer (Dattatray)',
    category: 'avatar',
    url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=400',
    description: 'Smiling progressive farmer profile photo'
  },
  {
    id: 'av_farmer_2',
    name: 'Progressive Youth Farmer (Suresh)',
    category: 'avatar',
    url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=400',
    description: 'Smart tech-enabled farmer'
  },
  {
    id: 'av_farmer_3',
    name: 'Women Farmer Leader (Sunita)',
    category: 'avatar',
    url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=400',
    description: 'Progressive organic farmer entrepreneur'
  }
];

// Fallback image generator in case external URL fails or is missing
export function getSafeImageUrl(url: string | undefined, category: string = 'crop', name?: string): string {
  const trimmed = (url || '').trim();
  const isSafe =
    trimmed.length > 5 &&
    !trimmed.includes('placeholder') &&
    (/^https:\/\//i.test(trimmed) ||
      (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
      /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(trimmed));
  if (isSafe) {
    return trimmed;
  }

  return getBestMatchingImage(category, name);
}

// Match exact local image by product/machine/ad name first, then category
export function getBestMatchingImage(category: string = 'crop', name: string = ''): string {
  const n = `${name} ${category}`.toLowerCase();
  if (n.includes('mahindra')) return '/images/tractor_mahindra.jpg';
  if (n.includes('swaraj')) return '/images/tractor_swaraj.jpg';
  if (n.includes('john deere') || n.includes('deere')) return '/images/tractor_johndeere.jpg';
  if (n.includes('kubota') || n.includes('mini tractor')) return '/images/tractor_kubota.jpg';
  if (n.includes('rotavator') || n.includes('tiller')) return '/images/rotavator.jpg';
  if (n.includes('plough') || n.includes('plow')) return '/images/plough.jpg';
  if (n.includes('seed drill') || n.includes('planter')) return '/images/seed_drill.jpg';
  if (n.includes('transplanter')) return '/images/rice_transplanter.jpg';
  if (n.includes('drone')) return '/images/agri_drone.jpg';
  if (n.includes('sprayer') || n.includes('mist blower')) return '/images/sprayer.jpg';
  if (n.includes('sugarcane harvester')) return '/images/sugarcane_harvester.jpg';
  if (n.includes('harvester') || n.includes('combine')) return '/images/combine_harvester.jpg';
  if (n.includes('thresher')) return '/images/thresher.jpg';
  if (n.includes('baler')) return '/images/baler.jpg';
  if (n.includes('jcb') || n.includes('excavator')) return '/images/jcb_excavator.jpg';
  if (n.includes('trolley') || n.includes('trailer')) return '/images/tractor_trolley.jpg';
  if (n.includes('tanker')) return '/images/water_tanker.jpg';
  if (n.includes('pump') || n.includes('solar')) return '/images/agri_pump.jpg';
  if (n.includes('drip') || n.includes('irrigation')) return '/images/drip_irrigation.jpg';
  if (n.includes('insurance') || n.includes('shield')) return '/images/crop_insurance.jpg';
  if (n.includes('flower') || n.includes('marigold') || n.includes('rose') || n.includes('gerbera') || n.includes('फुले')) return '/images/marigold_flowers.jpg';
  if (n.includes('poultry') || n.includes('egg') || n.includes('chicken') || n.includes('अंडे')) return '/images/poultry_farm.jpg';
  if (n.includes('seed') || n.includes('fertilizer') || n.includes('compost') || n.includes('nutrient') || n.includes('बियाणे') || n.includes('खत')) return '/images/seeds_fertilizer.jpg';
  if (n.includes('fodder') || n.includes('straw') || n.includes('चारा')) return '/images/baler.jpg';
  if (n.includes('tractor') || n.includes('machine')) return '/images/tractor_mahindra.jpg';
  if (n.includes('tomato') || n.includes('टोमॅटो')) return '/images/fresh_tomatoes.jpg';
  if (n.includes('onion') || n.includes('कांदा')) return '/images/red_onions.jpg';
  if (n.includes('mango') || n.includes('आंबा')) return '/images/alphonso_mangoes.jpg';
  if (n.includes('pomegranate') || n.includes('डाळिंब')) return '/images/bhagwa_pomegranate.jpg';
  if (n.includes('grape') || n.includes('द्राक्ष')) return '/images/nashik_grapes.jpg';
  if (n.includes('sugarcane') || n.includes('jaggery') || n.includes('ऊस') || n.includes('गूळ')) return '/images/sugarcane_crop.jpg';
  if (n.includes('milk') || n.includes('ghee') || n.includes('dairy') || n.includes('दूध') || n.includes('तूप')) return '/images/dairy_milk_ghee.jpg';
  if (n.includes('wheat') || n.includes('grain') || n.includes('pulse') || n.includes('jowar') || n.includes('bajra') || n.includes('गहू')) return '/images/organic_wheat.jpg';
  if (n.includes('fruit')) return '/images/alphonso_mangoes.jpg';
  if (n.includes('veg')) return '/images/fresh_tomatoes.jpg';
  return '/images/organic_wheat.jpg';
}

