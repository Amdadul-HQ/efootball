import { supabaseUrl } from "@/lib/supabase/config";

// Photos of famous players, all from Wikimedia Commons under free licences that
// require credit. They decorate the site and stand in for players who have not
// uploaded their own photo. Every one is credited on /credits.
export type StockPhoto = { file: string; name: string; credit: string; license: string; source: string; position: string };

export const PLAYER_PHOTOS: StockPhoto[] = [
  { file: "/players/messi-2022.jpg", name: "মেসি", credit: "Hossein Zohrevand", license: "CC BY 4.0", source: "https://commons.wikimedia.org/wiki/File:Lionel_Messi_WC2022.jpg", position: "62% 28%" },
  { file: "/players/neymar.jpg", name: "নেইমার", credit: "Granada", license: "CC BY-SA 4.0", source: "https://commons.wikimedia.org/wiki/File:20180610_FIFA_Friendly_Match_Austria_vs._Brazil_Neymar_850_1705.jpg", position: "50% 22%" },
  { file: "/players/ronaldo.jpg", name: "রোনালদো", credit: "Анна Нэсси", license: "CC BY-SA 3.0", source: "https://commons.wikimedia.org/wiki/File:Cristiano_Ronaldo_2018.jpg", position: "45% 18%" },
  { file: "/players/mbappe.jpg", name: "এমবাপে", credit: "Антон Зайцев", license: "CC BY-SA 3.0", source: "https://commons.wikimedia.org/wiki/File:Kylian_Mbapp%C3%A9_2018.jpg", position: "50% 22%" },
  { file: "/players/haaland.jpg", name: "হালান্ড", credit: "Jahrenvisuals", license: "CC BY 4.0", source: "https://commons.wikimedia.org/wiki/File:Erling_Braut_Haaland_Norway.jpg", position: "50% 18%" },
  { file: "/players/salah.jpg", name: "সালাহ", credit: "HazemGM (crop), Franco237", license: "CC BY-SA 4.0", source: "https://commons.wikimedia.org/wiki/File:Mohamed_Salah_2021_CAN_Final.jpg", position: "50% 22%" },
  { file: "/players/kane.jpg", name: "কেইন", credit: "Number 10", license: "CC BY 2.0", source: "https://commons.wikimedia.org/wiki/File:Harry_Kane_2023.jpg", position: "50% 15%" },
  { file: "/players/modric.jpg", name: "মদ্রিচ", credit: "Светлана Бекетова", license: "CC BY-SA 3.0", source: "https://commons.wikimedia.org/wiki/File:Luka_Modri%C4%87_in_2018.jpg", position: "50% 22%" },
  { file: "/players/vinicius.jpg", name: "ভিনিসিউস", credit: "Bryan Berlin", license: "CC BY-SA 4.0", source: "https://commons.wikimedia.org/wiki/File:Vin%C3%ADcius_J%C3%BAnior_Brazil_V_Morocco_13_June_2026-207_(cropped).jpg", position: "50% 15%" },
  { file: "/players/debruyne.jpg", name: "ডি ব্রুইনা", credit: "Кирилл Венедиктов", license: "CC BY-SA 3.0", source: "https://commons.wikimedia.org/wiki/File:Kevin_De_Bruyne_201807092.jpg", position: "50% 22%" },
  { file: "/players/lewandowski.jpg", name: "লেভানডফস্কি", credit: "Светлана Бекетова", license: "CC BY-SA 3.0", source: "https://commons.wikimedia.org/wiki/File:Robert_Lewandowski_2018,_JAP-POL_(cropped).jpg", position: "50% 20%" },
  { file: "/players/son.jpg", name: "সন", credit: "Ujishadow", license: "CC BY-SA 4.0", source: "https://commons.wikimedia.org/wiki/File:BFA_2023_-2_Heung-Min_Son_(cropped).jpg", position: "50% 20%" },
  { file: "/players/benzema.jpg", name: "বেনজেমা", credit: "Real Madrid", license: "CC BY 3.0", source: "https://commons.wikimedia.org/wiki/File:Karim_Benzema_wearing_Real_Madrid_home_kit_2021-2022.jpg", position: "50% 15%" },
  { file: "/players/bellingham.jpg", name: "বেলিংহাম", credit: "Struway2", license: "CC BY-SA 4.0", source: "https://commons.wikimedia.org/wiki/File:Jude_Bellingham_Birmingham_2019.jpg", position: "50% 18%" },
  { file: "/players/griezmann.jpg", name: "গ্রিজমান", credit: "Кирилл Венедиктов", license: "CC BY-SA 3.0", source: "https://commons.wikimedia.org/wiki/File:Antoine_Griezmann_2018.jpg", position: "50% 22%" },
];

function hash(text: string) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/** A famous player picked at random for this key, the same one every time. */
export function stockPhotoFor(key: string) {
  return PLAYER_PHOTOS[hash(key) % PLAYER_PHOTOS.length];
}

export type ShownPhoto = { src: string; position: string; stock: StockPhoto | null };

/** The user's own photo if they uploaded one, otherwise their assigned famous player. */
export function photoForPlayer(username: string, avatarPath: string | null | undefined): ShownPhoto {
  if (avatarPath) {
    return { src: `${supabaseUrl}/storage/v1/object/public/avatars/${avatarPath}`, position: "50% 30%", stock: null };
  }
  const stock = stockPhotoFor(username);
  return { src: stock.file, position: stock.position, stock };
}
