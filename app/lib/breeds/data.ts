/* The breed knowledge base: common dog and cat breeds with the typical ADULT size, weight and height from the
   breed standards (FCI, AKC, The Kennel Club; TICA / CFA for cats) and breed-club descriptions, rounded.
   These describe the breed, never the individual animal: the report shows them as "✧ please check".

   Size uses the report's own three categories (lib/ai/sizes.ts, matching in lib/lost-search.ts):
   Small up to ~10 kg · Medium ~10–25 kg · Large over ~25 kg. Toy breeds are Small, giant breeds Large.
   A breed whose range straddles a line gets the category most of the breed is in, or how people describe it
   (a Dachshund or a French Bulldog is a "small dog" to a finder). `size: null`: it varies too much to say
   (crosses like the Labradoodle) — Clue asks.

   Aliases: English, Portuguese (pt-PT and pt-BR), common nicknames, and the Russian names the app already knew.
   Accents, case, hyphens and small typos don't matter (lib/breeds/lookup.ts). An alias ending in "*" matches
   any word that starts with it ("сиамск*" → "сиамская", "сиамского"). */

export type BreedSpecies = "dog" | "cat"
/** The report's size values (Field "size", matching). */
export type SizeCategory = "Small" | "Medium" | "Large"

export type Breed = {
  id: string
  species: BreedSpecies
  /** The official name, as the breed standard spells it in English. */
  name: string
  /** Other names people use: nicknames, Portuguese and other languages. The name itself is always included. */
  aliases: string[]
  /** Typical adult size; null when it varies too much to say. */
  size: SizeCategory | null
  /** Typical adult weight, kg. */
  kg: [number, number]
  /** Typical adult height at the withers, cm (dogs). */
  cm?: [number, number]
}

/** A word that names a family of breeds of different sizes ("poodle", "schnauzer", "spaniel"). If every member
    is the same size, that size still applies ("retriever" → Large); otherwise Clue asks. */
export type BreedGroup = {
  id: string
  species: BreedSpecies
  /** What the breed field shows. */
  label: string
  aliases: string[]
  members: string[]
}

const dog = (id: string, name: string, size: SizeCategory | null, kg: [number, number], cm: [number, number], aliases: string[] = []): Breed => ({
  id,
  species: "dog",
  name,
  size,
  kg,
  cm,
  aliases: [name, ...aliases],
})
const cat = (id: string, name: string, kg: [number, number], aliases: string[] = []): Breed => ({
  id,
  species: "cat",
  name,
  // on the report's scale every cat is Small (≤ 10 kg); size is only asked and matched for dogs
  size: "Small",
  kg,
  aliases: [name, ...aliases],
})

export const BREEDS: Breed[] = [
  /* ---------- dogs: retrievers, shepherds, working dogs ---------- */
  dog("labrador-retriever", "Labrador Retriever", "Large", [25, 36], [55, 62], ["labrador", "lab", "labrador retriver", "retriever do labrador", "лабрадор*"]),
  dog("golden-retriever", "Golden Retriever", "Large", [25, 34], [51, 61], ["golden retriver", "goldie", "retriever dourado", "голден*", "золотистый ретривер"]),
  dog("german-shepherd", "German Shepherd Dog", "Large", [22, 40], [55, 65], ["german shepherd", "alsatian", "gsd", "pastor alemão", "pastor alemao", "немецкая овчарка", "немецкую овчарку"]),
  dog("belgian-malinois", "Belgian Malinois", "Large", [20, 34], [56, 66], ["malinois", "pastor belga", "pastor belga malinois", "малинуа"]),
  dog("australian-shepherd", "Australian Shepherd", "Medium", [16, 29], [46, 58], ["aussie", "pastor australiano", "австралийская овчарка"]),
  dog("border-collie", "Border Collie", "Medium", [14, 20], [46, 56], ["бордер колли", "бордер-колли"]),
  dog("rough-collie", "Rough Collie", "Large", [23, 34], [56, 66], ["lassie", "collie de pelo comprido", "колли"]),
  dog("shetland-sheepdog", "Shetland Sheepdog", "Small", [6, 12], [33, 41], ["sheltie", "pastor de shetland", "шелти"]),
  dog("rottweiler", "Rottweiler", "Large", [36, 60], [56, 69], ["rottie", "rotweiler", "ротвейлер*"]),
  dog("dobermann", "Dobermann", "Large", [27, 45], [61, 72], ["doberman", "doberman pinscher", "доберман*"]),
  dog("boxer", "Boxer", "Large", [25, 36], [53, 63], ["боксер*", "боксёр*"]),
  dog("siberian-husky", "Siberian Husky", "Medium", [16, 27], [51, 60], ["husky", "huskie", "husky siberiano", "хаски"]),
  dog("alaskan-malamute", "Alaskan Malamute", "Large", [34, 39], [58, 64], ["malamute", "malamute do alasca", "маламут*"]),
  dog("samoyed", "Samoyed", "Medium", [16, 30], [48, 60], ["samoieda", "самоед*"]),
  dog("akita", "Akita", "Large", [32, 59], [61, 71], ["akita inu", "акита*"]),
  dog("shiba-inu", "Shiba Inu", "Small", [7, 11], [34, 41], ["shiba", "сиба ину", "шиба ину"]),
  dog("bernese-mountain-dog", "Bernese Mountain Dog", "Large", [32, 52], [58, 70], ["bernese", "berner", "boieiro de berna", "бернский зенненхунд", "зенненхунд"]),
  dog("great-dane", "Great Dane", "Large", [45, 80], [71, 86], ["dogue alemão", "dogue alemao", "dog alemão", "dog alemao", "немецкий дог"]),
  dog("saint-bernard", "Saint Bernard", "Large", [54, 82], [65, 90], ["st bernard", "são bernardo", "sao bernardo", "сенбернар*"]),
  dog("newfoundland", "Newfoundland", "Large", [45, 70], [63, 74], ["terra nova", "terra-nova", "ньюфаундленд*"]),
  dog("leonberger", "Leonberger", "Large", [41, 77], [65, 80], ["леонбергер*"]),
  dog("cane-corso", "Cane Corso", "Large", [40, 50], [58, 70], ["corso", "кане корсо"]),
  dog("english-mastiff", "Mastiff", "Large", [54, 100], [70, 80], ["english mastiff", "mastim inglês", "mastim ingles", "мастиф*"]),
  dog("bullmastiff", "Bullmastiff", "Large", [45, 59], [61, 69], ["bull mastiff", "бульмастиф*"]),
  dog("rhodesian-ridgeback", "Rhodesian Ridgeback", "Large", [32, 39], [61, 69], ["ridgeback", "риджбек*"]),
  dog("weimaraner", "Weimaraner", "Large", [25, 40], [57, 70], ["braco de weimar", "веймаранер*"]),
  dog("dalmatian", "Dalmatian", "Large", [20, 32], [54, 61], ["dálmata", "dalmata", "далматин*"]),
  dog("airedale-terrier", "Airedale Terrier", "Large", [23, 29], [56, 61], ["airedale", "эрдельтерьер*"]),
  dog("giant-schnauzer", "Giant Schnauzer", "Large", [25, 39], [60, 70], ["schnauzer gigante", "ризеншнауцер*"]),
  dog("standard-schnauzer", "Standard Schnauzer", "Medium", [14, 20], [44, 50], ["schnauzer médio", "schnauzer medio", "миттельшнауцер*"]),
  dog("miniature-schnauzer", "Miniature Schnauzer", "Small", [5, 9], [30, 36], ["mini schnauzer", "schnauzer miniatura", "schnauzer anão", "schnauzer anao", "цвергшнауцер*"]),

  /* ---------- gundogs, hounds, sighthounds ---------- */
  dog("german-shorthaired-pointer", "German Shorthaired Pointer", "Large", [20, 32], [53, 64], ["gsp", "braco alemão", "braco alemao", "курцхаар*"]),
  dog("pointer", "Pointer", "Large", [20, 34], [53, 70], ["english pointer", "pointer inglês", "pointer ingles", "пойнтер*"]),
  dog("vizsla", "Hungarian Vizsla", "Medium", [20, 27], [53, 64], ["vizsla", "braco húngaro", "braco hungaro", "визсла", "выжла"]),
  dog("irish-setter", "Irish Setter", "Large", [27, 32], [58, 69], ["red setter", "setter irlandês", "setter irlandes", "ирландский сеттер"]),
  dog("english-setter", "English Setter", "Large", [20, 36], [61, 68], ["setter inglês", "setter ingles", "английский сеттер"]),
  dog("brittany", "Brittany", "Medium", [14, 18], [44, 52], ["brittany spaniel", "epagneul breton", "бретонский эпаньоль"]),
  dog("english-cocker-spaniel", "English Cocker Spaniel", "Medium", [12, 15], [38, 43], ["cocker spaniel inglês", "cocker spaniel ingles", "cocker inglês", "cocker ingles", "английский кокер спаниель"]),
  dog("american-cocker-spaniel", "American Cocker Spaniel", "Medium", [9, 14], [34, 39], ["american cocker", "cocker americano", "cocker spaniel americano", "американский кокер спаниель"]),
  dog("english-springer-spaniel", "English Springer Spaniel", "Medium", [18, 25], [48, 51], ["springer", "springer spaniel", "спрингер*"]),
  dog("cavalier-king-charles-spaniel", "Cavalier King Charles Spaniel", "Small", [6, 8], [30, 33], ["cavalier", "king charles", "cavalier king charles", "кавалер кинг чарльз"]),
  dog("beagle", "Beagle", "Medium", [9, 14], [33, 41], ["бигл*"]),
  dog("basset-hound", "Basset Hound", "Medium", [18, 29], [33, 38], ["basset", "бассет*"]),
  dog("bloodhound", "Bloodhound", "Large", [36, 50], [58, 69], ["cão de santo humberto", "cao de santo humberto", "бладхаунд*"]),
  dog("whippet", "Whippet", "Medium", [11, 18], [44, 56], ["уиппет*", "випет*"]),
  dog("greyhound", "Greyhound", "Large", [27, 40], [68, 76], ["galgo inglês", "galgo ingles", "грейхаунд*"]),
  dog("galgo-espanol", "Galgo Español", "Large", [20, 30], [60, 70], ["spanish greyhound", "galgo espanhol", "galgo español"]),
  dog("italian-greyhound", "Italian Greyhound", "Small", [3, 7], [32, 38], ["galgo italiano", "piccolo levriero italiano", "левретк*"]),
  dog("ibizan-hound", "Ibizan Hound", "Medium", [20, 25], [56, 74], ["podenco ibicenco", "podengo ibicenco"]),

  /* ---------- terriers, bull breeds ---------- */
  dog("staffordshire-bull-terrier", "Staffordshire Bull Terrier", "Medium", [11, 17], [36, 41], ["staffy", "staffie", "стаффорд*"]),
  dog("american-staffordshire-terrier", "American Staffordshire Terrier", "Medium", [18, 32], [43, 48], ["amstaff", "american staffordshire", "амстафф*"]),
  dog("american-pit-bull-terrier", "American Pit Bull Terrier", "Medium", [14, 27], [43, 53], ["pit bull", "pitbull", "pit bull terrier", "питбуль*", "пит буль"]),
  dog("bull-terrier", "Bull Terrier", "Medium", [22, 32], [51, 61], ["bullterrier", "бультерьер*"]),
  dog("jack-russell-terrier", "Jack Russell Terrier", "Small", [5, 8], [25, 30], ["jack russell", "jack russel", "jrt", "джек рассел*", "джек-рассел*"]),
  dog("yorkshire-terrier", "Yorkshire Terrier", "Small", [2, 3.5], [18, 23], ["yorkie", "yorkshire", "йорк*"]),
  dog("west-highland-white-terrier", "West Highland White Terrier", "Small", [7, 10], [25, 28], ["westie", "west highland", "вест хайленд*"]),
  dog("cairn-terrier", "Cairn Terrier", "Small", [6, 8], [24, 33], ["cairn", "керн терьер*"]),
  dog("scottish-terrier", "Scottish Terrier", "Small", [8, 10], [25, 28], ["scottie", "скотч терьер*"]),
  dog("fox-terrier", "Fox Terrier", "Small", [6, 9], [36, 39], ["foxie", "fox terrier de pelo liso", "fox terrier de pelo cerdoso", "фокстерьер*"]),
  dog("boston-terrier", "Boston Terrier", "Small", [5, 11], [38, 43], ["бостон терьер*"]),
  dog("french-bulldog", "French Bulldog", "Small", [8, 13], [28, 33], ["frenchie", "bulldog francês", "bulldog frances", "buldogue francês", "buldogue frances", "французский бульдог", "французского бульдога"]),
  dog("english-bulldog", "Bulldog", "Medium", [18, 25], [31, 40], ["english bulldog", "british bulldog", "bulldog inglês", "bulldog ingles", "buldogue inglês", "buldogue ingles", "английский бульдог", "бульдог*"]),
  dog("pug", "Pug", "Small", [6, 8], [25, 33], ["carlino", "мопс*"]),

  /* ---------- small companions ---------- */
  dog("chihuahua", "Chihuahua", "Small", [1.5, 3], [15, 23], ["chiuaua", "chihuaua", "chiwawa", "чихуахуа"]),
  dog("pomeranian", "Pomeranian", "Small", [1.5, 3.5], [15, 18], ["pom", "lulu da pomerânia", "lulu da pomerania", "spitz anão", "spitz anao", "померанский шпиц"]),
  dog("german-spitz", "German Spitz", "Small", [5, 11], [23, 38], ["spitz alemão", "spitz alemao", "klein spitz", "kleinspitz", "немецкий шпиц"]),
  dog("japanese-spitz", "Japanese Spitz", "Small", [5, 10], [30, 38], ["spitz japonês", "spitz japones", "японский шпиц"]),
  dog("keeshond", "Keeshond", "Medium", [14, 18], [43, 46], ["wolfspitz", "кеесхонд", "вольфшпиц"]),
  dog("maltese", "Maltese", "Small", [2, 4], [20, 25], ["maltês", "bichon maltês", "bichon maltes", "мальтез*", "мальтийская болонка"]),
  dog("shih-tzu", "Shih Tzu", "Small", [4, 7], [20, 28], ["shihtzu", "shitzu", "ши тцу", "ши-тцу"]),
  dog("bichon-frise", "Bichon Frise", "Small", [5, 8], [24, 29], ["bichon", "bichon frisé", "бишон*"]),
  dog("havanese", "Havanese", "Small", [3, 6], [22, 29], ["bichon havanês", "bichon havanes", "гаванский бишон"]),
  dog("lhasa-apso", "Lhasa Apso", "Small", [5, 8], [25, 28], ["lhasa", "лхаса апсо"]),
  dog("pekingese", "Pekingese", "Small", [3, 6], [15, 23], ["pekinese", "pequinês", "pequines", "пекинес*"]),
  dog("papillon", "Papillon", "Small", [2, 5], [20, 28], ["папийон*"]),
  dog("miniature-pinscher", "Miniature Pinscher", "Small", [4, 5], [25, 30], ["min pin", "pinscher", "pinscher miniatura", "pinscher anão", "pinscher anao", "цвергпинчер*"]),
  dog("toy-poodle", "Toy Poodle", "Small", [2, 3], [24, 28], ["poodle toy", "caniche toy", "той пудель", "той-пудель"]),
  dog("miniature-poodle", "Miniature Poodle", "Small", [5, 8], [28, 38], ["mini poodle", "poodle miniatura", "caniche anão", "caniche anao", "caniche miniatura", "миниатюрный пудель"]),
  dog("standard-poodle", "Standard Poodle", "Large", [18, 32], [45, 60], ["poodle standard", "poodle gigante", "caniche grande", "caniche gigante", "королевский пудель", "большой пудель"]),
  dog("standard-dachshund", "Dachshund", "Small", [7, 14.5], [20, 27], ["standard dachshund", "teckel", "dackel", "sausage dog", "wiener dog", "doxie", "salsicha", "cão salsicha", "cao salsicha", "такс*"]),
  dog("miniature-dachshund", "Miniature Dachshund", "Small", [4, 5], [13, 18], ["mini dachshund", "teckel anão", "teckel anao", "teckel miniatura", "миниатюрная такса", "кроличья такса"]),
  dog("pembroke-welsh-corgi", "Pembroke Welsh Corgi", "Medium", [10, 14], [25, 30], ["pembroke", "corgi pembroke", "вельш корги пемброк"]),
  dog("cardigan-welsh-corgi", "Cardigan Welsh Corgi", "Medium", [11, 17], [27, 32], ["corgi cardigan", "вельш корги кардиган"]),
  dog("chow-chow", "Chow Chow", "Medium", [20, 32], [43, 56], ["чау чау", "чау-чау"]),

  /* ---------- Portuguese breeds ---------- */
  dog("portuguese-podengo-small", "Portuguese Podengo (small)", "Small", [4, 6], [20, 30], ["podengo pequeno", "podengo português pequeno", "podengo portugues pequeno", "small podengo", "podengo small"]),
  dog("portuguese-podengo-medium", "Portuguese Podengo (medium)", "Medium", [16, 20], [40, 54], ["podengo médio", "podengo medio", "podengo português médio", "podengo portugues medio", "medium podengo", "podengo medium"]),
  dog("portuguese-podengo-large", "Portuguese Podengo (large)", "Large", [20, 30], [55, 70], ["podengo grande", "podengo português grande", "podengo portugues grande", "large podengo", "podengo large"]),
  dog("portuguese-water-dog", "Portuguese Water Dog", "Medium", [16, 27], [43, 57], ["cão de água português", "cao de agua portugues", "cão de água", "cao de agua", "cão d'água", "португальская водяная собака"]),
  dog("estrela-mountain-dog", "Estrela Mountain Dog", "Large", [40, 60], [62, 73], ["cão da serra da estrela", "cao da serra da estrela", "serra da estrela"]),
  dog("rafeiro-do-alentejo", "Rafeiro do Alentejo", "Large", [35, 60], [64, 74], ["rafeiro alentejano"]),
  dog("portuguese-sheepdog", "Portuguese Sheepdog", "Medium", [12, 18], [40, 55], ["cão da serra de aires", "cao da serra de aires", "serra de aires"]),
  dog("portuguese-pointer", "Portuguese Pointer", "Medium", [16, 27], [48, 60], ["perdigueiro português", "perdigueiro portugues", "perdigueiro"]),
  dog("castro-laboreiro-dog", "Castro Laboreiro Dog", "Large", [30, 40], [55, 64], ["cão de castro laboreiro", "cao de castro laboreiro", "castro laboreiro"]),
  dog("transmontano-mastiff", "Transmontano Mastiff", "Large", [50, 65], [66, 80], ["cão de gado transmontano", "cao de gado transmontano"]),

  /* ---------- crosses: sizes vary too much to say ---------- */
  dog("labradoodle", "Labradoodle", null, [7, 30], [35, 62], ["лабрадудль"]),
  dog("goldendoodle", "Goldendoodle", null, [7, 40], [35, 66], ["groodle"]),
  dog("cockapoo", "Cockapoo", null, [3, 11], [25, 38], ["cockerpoo", "spoodle"]),
  dog("cavapoo", "Cavapoo", null, [4, 11], [23, 36], ["cavoodle"]),
  dog("pomsky", "Pomsky", null, [9, 14], [25, 38], []),

  /* ---------- cats ---------- */
  cat("maine-coon", "Maine Coon", [5, 11], ["maine coon cat", "мейн кун", "мейн-кун", "мейнкун*"]),
  cat("siamese", "Siamese", [3, 5], ["siamese cat", "siamês", "siames", "сиамск*"]),
  cat("persian", "Persian", [3, 6], ["persian cat", "persa", "gato persa", "персидск*", "перс"]),
  cat("british-shorthair", "British Shorthair", [4, 8], ["british blue", "britânico de pelo curto", "britanico de pelo curto", "британ*"]),
  cat("bengal", "Bengal", [4, 7], ["bengal cat", "gato bengal", "бенгал*"]),
  cat("sphynx", "Sphynx", [3, 5], ["sphinx", "esfinge", "gato esfinge", "сфинкс*"]),
  cat("ragdoll", "Ragdoll", [4.5, 9], ["регдолл*", "рэгдолл*"]),
  cat("norwegian-forest-cat", "Norwegian Forest Cat", [4, 9], ["norwegian forest", "wegie", "gato da floresta norueguesa", "norueguês da floresta", "norueguês da floresta", "норвежская лесная"]),
  cat("russian-blue", "Russian Blue", [3, 5.5], ["azul russo", "русская голубая"]),
  cat("scottish-fold", "Scottish Fold", [3, 6], ["скоттиш фолд", "шотландская вислоухая", "вислоух*"]),
  cat("abyssinian", "Abyssinian", [3, 5], ["abissínio", "abissinio", "абиссин*"]),
  cat("birman", "Birman", [3, 6], ["sacred cat of burma", "sagrado da birmânia", "sagrado da birmania", "священная бирманская"]),
  cat("burmese", "Burmese", [3, 6], ["burmês", "burmes", "бурманск*"]),
  cat("exotic-shorthair", "Exotic Shorthair", [3, 6], ["gato exótico", "gato exotico", "экзот*"]),
  cat("devon-rex", "Devon Rex", [2.5, 4], ["девон рекс"]),
  cat("cornish-rex", "Cornish Rex", [2.5, 4.5], ["корниш рекс"]),
  cat("turkish-angora", "Turkish Angora", [3, 5], ["angora", "angorá", "angorá turco", "angora turco", "турецкая ангора", "ангор*"]),
  cat("oriental-shorthair", "Oriental Shorthair", [3, 5], ["oriental cat", "gato oriental", "ориентал*"]),
]

export const GROUPS: BreedGroup[] = [
  { id: "poodle", species: "dog", label: "Poodle", aliases: ["poodle", "caniche", "пудел*"], members: ["toy-poodle", "miniature-poodle", "standard-poodle"] },
  { id: "schnauzer", species: "dog", label: "Schnauzer", aliases: ["schnauzer", "шнауцер*"], members: ["miniature-schnauzer", "standard-schnauzer", "giant-schnauzer"] },
  { id: "podengo", species: "dog", label: "Portuguese Podengo", aliases: ["podengo", "podengo português", "podengo portugues", "portuguese podengo", "podenco", "поденго"], members: ["portuguese-podengo-small", "portuguese-podengo-medium", "portuguese-podengo-large"] },
  { id: "dachshund", species: "dog", label: "Dachshund", aliases: ["dachshund", "daschund", "dachsund", "dashund"], members: ["standard-dachshund", "miniature-dachshund"] },
  { id: "spaniel", species: "dog", label: "Spaniel", aliases: ["spaniel", "spaniels", "épagneul", "спаниел*", "спаниэл*"], members: ["english-cocker-spaniel", "american-cocker-spaniel", "english-springer-spaniel", "cavalier-king-charles-spaniel", "brittany"] },
  { id: "cocker", species: "dog", label: "Cocker Spaniel", aliases: ["cocker", "cocker spaniel", "кокер*"], members: ["english-cocker-spaniel", "american-cocker-spaniel"] },
  { id: "corgi", species: "dog", label: "Welsh Corgi", aliases: ["corgi", "welsh corgi", "корги"], members: ["pembroke-welsh-corgi", "cardigan-welsh-corgi"] },
  { id: "retriever", species: "dog", label: "Retriever", aliases: ["retriever", "retriver", "ретривер*"], members: ["labrador-retriever", "golden-retriever"] },
  { id: "galgo", species: "dog", label: "Galgo", aliases: ["galgo", "galga"], members: ["galgo-espanol", "greyhound"] },
  { id: "shepherd", species: "dog", label: "Shepherd", aliases: ["shepherd", "sheepdog", "pastor", "овчарк*"], members: ["german-shepherd", "belgian-malinois", "australian-shepherd", "portuguese-sheepdog"] },
  { id: "collie", species: "dog", label: "Collie", aliases: ["collie"], members: ["rough-collie", "border-collie"] },
  // "spitz" / "шпиц" alone means one of the small fluffy ones; the Keeshond (Wolfspitz) is named as such
  { id: "spitz", species: "dog", label: "Spitz", aliases: ["spitz", "шпиц*"], members: ["pomeranian", "german-spitz", "japanese-spitz"] },
  { id: "terrier", species: "dog", label: "Terrier", aliases: ["terrier", "terriers", "терьер*"], members: ["jack-russell-terrier", "yorkshire-terrier", "west-highland-white-terrier", "staffordshire-bull-terrier", "american-staffordshire-terrier", "airedale-terrier", "fox-terrier", "cairn-terrier", "scottish-terrier", "boston-terrier", "bull-terrier"] },
]

/** Breeds that people (and photo models) easily take for one another: a coat, a colour and a build alike. For
    matching, two different breeds from one list may still be the same animal; two breeds that share no list are a
    clear difference (a dachshund is never a spitz). Dogs only: most cats are of no breed, and their breed is a guess. */
export const LOOKALIKES: string[][] = [
  // retrievers and their crosses
  ["labrador-retriever", "golden-retriever", "labradoodle", "goldendoodle"],
  ["golden-retriever", "irish-setter", "english-setter"],
  // curly coats
  ["toy-poodle", "miniature-poodle", "standard-poodle", "labradoodle", "goldendoodle", "cockapoo", "cavapoo", "portuguese-water-dog", "bichon-frise"],
  ["portuguese-water-dog", "portuguese-sheepdog", "labradoodle", "goldendoodle"],
  // shepherds and herders
  ["german-shepherd", "belgian-malinois", "castro-laboreiro-dog"],
  ["border-collie", "australian-shepherd", "rough-collie", "shetland-sheepdog"],
  // spitz types and northern dogs
  ["pomeranian", "german-spitz", "japanese-spitz", "keeshond", "pomsky", "samoyed", "chow-chow"],
  ["siberian-husky", "alaskan-malamute", "pomsky", "samoyed"],
  ["akita", "shiba-inu"],
  // small long coats
  ["chihuahua", "pomeranian", "papillon", "german-spitz"],
  ["maltese", "bichon-frise", "havanese", "shih-tzu", "lhasa-apso", "pekingese", "west-highland-white-terrier", "toy-poodle", "cockapoo", "cavapoo"],
  // small short coats
  ["chihuahua", "miniature-pinscher", "italian-greyhound", "portuguese-podengo-small"],
  ["jack-russell-terrier", "fox-terrier", "beagle", "portuguese-podengo-small"],
  ["miniature-pinscher", "dobermann", "rottweiler"],
  // flat faces
  ["french-bulldog", "boston-terrier", "pug", "english-bulldog"],
  // bull types and mastiffs
  ["staffordshire-bull-terrier", "american-staffordshire-terrier", "american-pit-bull-terrier", "boxer", "bull-terrier"],
  ["english-mastiff", "bullmastiff", "cane-corso", "boxer", "great-dane", "transmontano-mastiff", "rafeiro-do-alentejo"],
  ["estrela-mountain-dog", "rafeiro-do-alentejo", "transmontano-mastiff", "leonberger", "saint-bernard", "bernese-mountain-dog", "newfoundland"],
  // sighthounds and podengos
  ["greyhound", "galgo-espanol", "whippet", "italian-greyhound", "ibizan-hound", "portuguese-podengo-large"],
  ["portuguese-podengo-large", "ibizan-hound"],
  // scent hounds and pointers
  ["beagle", "basset-hound", "bloodhound"],
  ["pointer", "german-shorthaired-pointer", "portuguese-pointer", "weimaraner", "vizsla", "rhodesian-ridgeback"],
  // spaniels
  ["english-cocker-spaniel", "american-cocker-spaniel", "english-springer-spaniel", "cavalier-king-charles-spaniel", "brittany", "cockapoo", "cavapoo"],
  // wire coats
  ["miniature-schnauzer", "standard-schnauzer", "giant-schnauzer", "airedale-terrier", "scottish-terrier", "cairn-terrier", "west-highland-white-terrier"],
  ["pembroke-welsh-corgi", "cardigan-welsh-corgi"],
]

/** One breed in several sizes: for matching they are the same breed ("Dachshund" and "Miniature Dachshund"). */
export const VARIETIES: string[][] = [
  ["standard-dachshund", "miniature-dachshund"],
  ["toy-poodle", "miniature-poodle", "standard-poodle"],
  ["miniature-schnauzer", "standard-schnauzer", "giant-schnauzer"],
  ["portuguese-podengo-small", "portuguese-podengo-medium", "portuguese-podengo-large"],
  ["english-cocker-spaniel", "american-cocker-spaniel"],
]

/** Words that say "no single breed": mixed breed, mongrel, mutt… (English, Portuguese, Russian). */
export const MIXED_WORDS = [
  "mixed breed", "mixed-breed", "crossbreed", "cross breed", "crossbred", "mongrel", "mutt",
  "srd", "sem raça", "sem raça definida", "sem raca", "sem raca definida", "rafeiro", "rafeira", "vira lata", "vira-lata", "viralata",
  "arraçado", "arraçada", "arracado", "arracada", "mestiço", "mestiça", "mestico", "mestica",
  "domestic shorthair", "domestic longhair", "dsh", "dlh", "moggy", "moggie", "gato comum", "gato europeu comum", "europeu comum",
  "метис*", "дворняж*", "дворянин", "беспородн*", "помесь",
]
/** Words that mean a cross only next to a breed ("labrador mix", "cruzado de beagle"); alone they are ordinary words
    ("mixed colours", "crossed the road"). */
export const CROSS_WORDS = ["mix", "mixed", "cross", "cruzado", "cruzada", "cruzamento"]
