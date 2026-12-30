// ── Films that play directly in the app ─────────────────────────────────────
// Full films hosted by Wikimedia Commons, which only accepts works that are in
// the public domain or under a free licence. Each file below was opened in a
// browser on 2026-12-30 and plays.
//   file     name of the file on Commons ("dir" is its storage folder there)
//   blender  made by the Blender Foundation, licence Creative Commons BY
//   runtime  minutes, only where another film has the same title and year
//   also     other titles TMDB may use
//   english  another copy whose title cards are in English, for a film whose
//            main file has them in another language ("first": play that one
//            unless told otherwise; "minutes": it is a shorter version)
//   subs     languages of the subtitles Commons has for the main file, needed
//            to follow the film in English
//   intro    seconds where the opening credits start and end in this very file,
//            read on its pictures one by one. Left out where the film opens on
//            the story, or where nobody checked.
// All the talking films are the original English versions, and the title cards
// of the other silent ones are in English.
// Left out on purpose: copies whose restoration or music is under copyright.

export const FREE_FILMS = [
  { title: "Charade", year: 1963, dir: "e/ef", file: "Charade_(Stanley_Donen,_1963).webm", genres: ["comedy"], intro: [61, 189] },
  { title: "Night of the Living Dead", year: 1968, dir: "2/24", file: "Night_of_the_Living_Dead_(1968).webm", genres: ["horror"], also: ["La Nuit des morts-vivants"], intro: [0, 126] },
  { title: "Big Buck Bunny", year: 2008, dir: "c/c0", file: "Big_Buck_Bunny_4K.webm", genres: ["animation", "comedy"], blender: true },
  { title: "His Girl Friday", year: 1940, dir: "d/df", file: "His_Girl_Friday_(1940)_by_Howard_Hawks.webm", genres: ["comedy"], intro: [0, 60] },
  { title: "Sintel", year: 2010, dir: "7/79", file: "Sintel_movie_-_Blender_Fondation.ogv", genres: ["animation"], blender: true },
  { title: "Nosferatu", year: 1922, dir: "7/78", file: "Nosferatu_(1922).webm", genres: ["silent", "horror"], also: ["Nosferatu, eine Symphonie des Grauens", "Nosferatu le vampire", "Nosferatu: A Symphony of Horror"], subs: ["en"], english: { dir: "0/02", file: "Nosferatu_(1922,_English_titles_1947).webm", tag: "480p", first: true } },
  { title: "McLintock!", year: 1963, dir: "0/02", file: "McLintock!_(1963_film).webm", genres: ["western", "comedy"], intro: [0, 118] },
  { title: "Sprite Fright", year: 2021, dir: "7/76", file: "Sprite_Fright_-_Blender_Open_Movie-full_movie.webm", genres: ["animation", "horror"], blender: true },
  { title: "The General", year: 1926, dir: "e/ee", file: "The_General_(1926).webm", genres: ["silent", "comedy"] },
  { title: "The Stranger", year: 1946, dir: "b/bd", file: "The_Stranger_(Orson_Welles,_1946).webm", genres: ["noir"], runtime: 95, intro: [0, 73] },
  { title: "Tears of Steel", year: 2012, dir: "1/10", file: "Tears_of_Steel_in_4k_-_Official_Blender_Foundation_release.webm", genres: ["scifi"], blender: true },
  { title: "Carnival of Souls", year: 1962, dir: "6/69", file: "Carnival_of_Souls_(1962)_by_Herk_Harvey.webm", genres: ["horror"], intro: [104, 197.5] },
  { title: "A Star Is Born", year: 1937, dir: "b/be", file: "A_Star_Is_Born_(1937).webm", genres: [], intro: [0, 70.5] },
  { title: "Spring", year: 2019, dir: "a/a5", file: "Spring_-_Blender_Open_Movie.webm", genres: ["animation"], blender: true, runtime: 8 },
  { title: "The Cabinet of Dr. Caligari", year: 1920, dir: "8/88", file: "The_Cabinet_of_Dr._Caligari_(1920).webm", genres: ["silent", "horror"], also: ["Das Cabinet des Dr. Caligari", "Le Cabinet du docteur Caligari"], subs: ["en"], english: { dir: "5/57", file: "The_Cabinet_of_Dr._Caligari.webm", tag: "480p", minutes: 51 } },
  { title: "The Little Shop of Horrors", year: 1960, dir: "2/20", file: "The_Little_Shop_of_Horrors_(1960)_by_Roger_Corman.webm", genres: ["comedy", "horror"], intro: [0, 110] },
  { title: "Gulliver's Travels", year: 1939, dir: "b/bb", file: "Gulliver's_Travels_(1939).webm", genres: ["animation"], intro: [0, 103] },
  { title: "Detour", year: 1945, dir: "b/b7", file: "Detour_(1945)_by_Edgar_G._Ulmer.webm", genres: ["noir"], runtime: 68, intro: [0, 78] },
  { title: "Cosmos Laundromat", year: 2015, dir: "3/36", file: "Cosmos_Laundromat_-_First_Cycle_-_Official_Blender_Foundation_release.webm", genres: ["animation"], blender: true, also: ["Cosmos Laundromat: First Cycle", "Cosmos Laundromat - First Cycle"] },
  { title: "Meet John Doe", year: 1941, dir: "3/3e", file: "Meet_John_Doe_(1941)_by_Frank_Capra.webm", genres: ["comedy"], intro: [0, 79] },
  { title: "Sherlock Jr.", year: 1924, dir: "9/95", file: "Sherlock_Jr._(1924).webm", genres: ["silent", "comedy"], also: ["Sherlock, Jr."] },
  { title: "Plan 9 from Outer Space", year: 1959, dir: "e/e8", file: "Plan_9_from_Outer_Space_(1959_film).webm", genres: ["scifi", "horror"], intro: [84, 160] },
  { title: "Charge", year: 2022, dir: "7/7a", file: "Charge_-_Blender_Open_Movie-full_movie.webm", genres: ["animation", "scifi"], blender: true, runtime: 4 },
  { title: "The Phantom of the Opera", year: 1925, dir: "c/c4", file: "The_Phantom_of_the_Opera_(1925).webm", genres: ["silent", "horror"] },
  { title: "Penny Serenade", year: 1941, dir: "1/14", file: "Penny_Serenade_(1941)_by_George_Stevens.webm", genres: [], intro: [0, 45] },
  { title: "The Most Dangerous Game", year: 1932, dir: "c/c8", file: "The_Most_Dangerous_Game_(1932).webm", genres: ["horror"], intro: [0, 76] },
  { title: "Wing It!", year: 2023, dir: "3/38", file: "WING_IT!_-_Blender_Open_Movie-full_movie.webm", genres: ["animation", "comedy"], blender: true, runtime: 4, also: ["Wing It"] },
  { title: "White Zombie", year: 1932, dir: "3/38", file: "White_Zombie_(1932)_by_Victor_Hugo_Halperin_HR.webm", genres: ["horror"], intro: [0, 81] },
  { title: "Steamboat Bill, Jr.", year: 1928, dir: "9/92", file: "Steamboat_Bill_Jr._(1928)_by_Charles_Riesner.webm", genres: ["silent", "comedy"] },
  { title: "The Terror", year: 1963, dir: "e/e7", file: "The_Terror_(1963).webm", genres: ["horror"], runtime: 80, intro: [104.5, 208] },
  { title: "Coffee Run", year: 2020, dir: "3/3f", file: "Coffee_Run_-_Blender_Open_Movie-full_movie.webm", genres: ["animation", "comedy"], blender: true, runtime: 3 },
  { title: "The Hunchback of Notre Dame", year: 1923, dir: "f/f1", file: "The_Hunchback_of_Notre_Dame_(Wallace_Worsley,_1923).webm", genres: ["silent"] },
  { title: "Dementia 13", year: 1963, dir: "1/10", file: "Dementia_13_(1963)_by_Francis_Ford_Coppola_3.webm", genres: ["horror"] },
  { title: "Elephants Dream", year: 2006, dir: "a/a2", file: "Elephants_Dream_(2006).webm", genres: ["animation", "scifi"], blender: true },
];
