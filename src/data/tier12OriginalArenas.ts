import type {
  ArenaBoardStyleId,
  ArenaDesignId,
  ArenaInteriorFeatures,
  ArenaInteriorId,
  ArenaLightingPresetId,
  ArenaRoofOverrideId,
} from '../utils/arenaArchitecture';

export interface OriginalClubArenaProfile {
  arenaName: string;
  interiorId: ArenaInteriorId;
  designId: ArenaDesignId;
  roofOverride?: ArenaRoofOverrideId;
  lightingPreset?: ArenaLightingPresetId;
  boardStyle?: ArenaBoardStyleId;
  seatColorOverride?: string;
  apronColorOverride?: string;
  creaseColorOverride?: string;
  features?: Partial<ArenaInteriorFeatures>;
}

/**
 * Curated original real-world arena names & authentic 3D architectural designs
 * for all 326 Tier 1 & Tier 2 clubs across all 13 playable European leagues.
 */
export const TIER12_ORIGINAL_ARENAS: Record<string, OriginalClubArenaProfile> = {
  // =========================================================================
  // GERMANY (GER) — 1. Bundesliga (18) & 2. Bundesliga (18)
  // =========================================================================
  'SC Magdeburg': {
    arenaName: 'GETEC Arena, Magdeburg',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
    boardStyle: 'jumbotron_cube',
    seatColorOverride: '#164E3B',
    features: { filledCorners: true, standingTerrace: true, centerJumbotron: true },
  },
  'SC Magdeburg II': {
    arenaName: 'Wolfgang-Lakenmacher-Halle, Magdeburg',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'SC Magdeburg Youngsters': {
    arenaName: 'Wolfgang-Lakenmacher-Halle, Magdeburg',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'Füchse Berlin': {
    arenaName: 'Max-Schmeling-Halle, Berlin',
    interiorId: 'cyber_obsidian_arena',
    designId: 'obsidian_pro',
    lightingPreset: 'cyber_ice',
    boardStyle: 'halo_ring',
    seatColorOverride: '#1E293B',
    features: { filledCorners: true, centerJumbotron: true },
  },
  'SG Flensburg-Handewitt': {
    arenaName: 'GP JOULE Arena, Flensburg',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
    seatColorOverride: '#1D3557',
    features: { standingTerrace: true, filledCorners: false },
  },
  'THW Kiel': {
    arenaName: 'Wunderino Arena, Kiel',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
    lightingPreset: 'broadcast_white',
    boardStyle: 'halo_ring',
    seatColorOverride: '#1E293B',
    apronColorOverride: '#14233F',
    features: { filledCorners: true, vipSuites: true, centerJumbotron: true },
  },
  'MT Melsungen': {
    arenaName: 'Rothenbach-Halle, Kassel',
    interiorId: 'continental_brutalist',
    designId: 'terracotta_courtside',
    boardStyle: 'jumbotron_cube',
    seatColorOverride: '#7F1D1D',
  },
  'Rhein-Neckar Löwen': {
    arenaName: 'SAP Arena, Mannheim',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_gold',
    lightingPreset: 'broadcast_white',
    boardStyle: 'halo_ring',
    seatColorOverride: '#1E3A5F',
    features: { filledCorners: true, vipSuites: true, centerJumbotron: true },
  },
  'TSV Hannover-Burgdorf': {
    arenaName: 'ZAG Arena, Hannover',
    interiorId: 'alpine_glass_pavilion',
    designId: 'bundesliga_navy',
    boardStyle: 'jumbotron_cube',
    seatColorOverride: '#1E293B',
    features: { filledCorners: true, centerJumbotron: true },
  },
  'VfL Gummersbach': {
    arenaName: 'SCHWALBE arena, Gummersbach',
    interiorId: 'nordic_timber_hall',
    designId: 'bundesliga_navy',
    lightingPreset: 'warm_amber',
    seatColorOverride: '#1E3A8A',
  },
  'SC DHfK Leipzig': {
    arenaName: 'QUARTERBACK Immobilien ARENA, Leipzig',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
    lightingPreset: 'broadcast_white',
    boardStyle: 'jumbotron_cube',
    seatColorOverride: '#1E293B',
    apronColorOverride: '#007A3D',
    features: { filledCorners: true, vipSuites: true, centerJumbotron: true },
  },
  'TBV Lemgo Lippe': {
    arenaName: 'Phoenix Contact Arena, Lemgo',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
    seatColorOverride: '#1E3A8A',
  },
  'Frisch Auf Göppingen': {
    arenaName: 'EWS Arena, Göppingen',
    interiorId: 'hexenkessel_cauldron',
    designId: 'bundesliga_navy',
    seatColorOverride: '#155E3D',
    features: { standingTerrace: true, filledCorners: true },
  },
  'HC Erlangen': {
    arenaName: 'Arena Nürnberger Versicherung, Nürnberg',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
    lightingPreset: 'broadcast_white',
    boardStyle: 'jumbotron_cube',
    seatColorOverride: '#1E293B',
    apronColorOverride: '#132244',
    features: { filledCorners: true, centerJumbotron: true },
  },
  'HSG Wetzlar': {
    arenaName: 'Buderus Arena Wetzlar',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
    seatColorOverride: '#166534',
  },
  'HSV Hamburg': {
    arenaName: 'Sporthalle Hamburg',
    interiorId: 'mediterranean_palau',
    designId: 'bundesliga_navy',
    roofOverride: 'timber_arches',
    seatColorOverride: '#1E3A8A',
  },
  'TVB Stuttgart': {
    arenaName: 'Porsche-Arena, Stuttgart',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
    lightingPreset: 'broadcast_white',
    boardStyle: 'jumbotron_cube',
    seatColorOverride: '#1F2937',
    features: { filledCorners: true, centerJumbotron: true },
  },
  'ThSV Eisenach': {
    arenaName: 'Werner-Aßmann-Halle, Eisenach',
    interiorId: 'hexenkessel_cauldron',
    designId: 'classic_walnut',
    lightingPreset: 'warm_amber',
    features: { standingTerrace: true },
  },
  '1. VfL Potsdam': {
    arenaName: 'MBS Arena Potsdam',
    interiorId: 'continental_brutalist',
    designId: 'bundesliga_navy',
  },
  'SG BBM Bietigheim': {
    arenaName: 'EgeTrans Arena, Bietigheim',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
  },
  // GER Tier 2
  'Bergischer HC': {
    arenaName: 'Uni-Halle, Wuppertal',
    interiorId: 'continental_brutalist',
    designId: 'bundesliga_navy',
  },
  'HBW Balingen-Weilstetten': {
    arenaName: 'Sparkassen-Arena, Balingen',
    interiorId: 'hexenkessel_cauldron',
    designId: 'terracotta_courtside',
    features: { standingTerrace: true },
  },
  'TuS N-Lübbecke': {
    arenaName: 'MERKUR Arena, Lübbecke',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
  'HSG Nordhorn-Lingen': {
    arenaName: 'Euregium, Nordhorn',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'GWD Minden': {
    arenaName: 'Kampa-Halle, Minden',
    interiorId: 'nordic_timber_hall',
    designId: 'bundesliga_navy',
  },
  'HC Elbflorenz Dresden': {
    arenaName: 'BallsportARENA Dresden',
    interiorId: 'cyber_obsidian_arena',
    designId: 'obsidian_pro',
  },
  'ASV Hamm-Westfalen': {
    arenaName: 'WESTPRESS arena, Hamm',
    interiorId: 'continental_brutalist',
    designId: 'championship_taraflex',
  },
  'HSC 2000 Coburg': {
    arenaName: 'HUK-COBURG arena, Coburg',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_gold',
  },
  'Dessau-Roßlauer HV': {
    arenaName: 'Anhalt-Arena, Dessau',
    interiorId: 'mediterranean_palau',
    designId: 'bundesliga_navy',
  },
  'VfL Eintracht Hagen': {
    arenaName: 'Ischelandhalle, Hagen',
    interiorId: 'nordic_timber_hall',
    designId: 'chevron_parquet',
  },
  'Die Eulen Ludwigshafen': {
    arenaName: 'Friedrich-Ebert-Halle, Ludwigshafen',
    interiorId: 'hexenkessel_cauldron',
    designId: 'terracotta_courtside',
  },
  'TV Großwallstadt': {
    arenaName: 'Untermainhalle, Elsenfeld',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
    lightingPreset: 'warm_amber',
  },
  'TV Hüttenberg': {
    arenaName: 'Sportzentrum Hüttenberg',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'TSV Bayer Dormagen': {
    arenaName: 'TSV Bayer Sportcenter, Dormagen',
    interiorId: 'continental_brutalist',
    designId: 'bundesliga_navy',
  },
  'TUSEM Essen': {
    arenaName: 'Sporthalle Am Hallo, Essen',
    interiorId: 'nordic_timber_hall',
    designId: 'terracotta_courtside',
  },
  'TuS Ferndorf': {
    arenaName: 'Sporthalle Stählerwiese, Kreuztal',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'HSG Konstanz': {
    arenaName: 'Schänzle-Sporthalle, Konstanz',
    interiorId: 'continental_brutalist',
    designId: 'championship_gold',
  },
  'HSG Krefeld Niederrhein': {
    arenaName: 'Glockenspitzhalle, Krefeld',
    interiorId: 'nordic_timber_hall',
    designId: 'championship_gold',
  },

  // =========================================================================
  // DENMARK (DEN) — Herreligaen (14) & 1. Division (14)
  // =========================================================================
  'Aalborg Håndbold': {
    arenaName: 'Sparekassen Danmark Arena, Aalborg',
    interiorId: 'alpine_glass_pavilion',
    designId: 'scandi_mint',
    lightingPreset: 'broadcast_white',
    boardStyle: 'halo_ring',
    seatColorOverride: '#991B1B',
    features: { filledCorners: true, vipSuites: true, centerJumbotron: true },
  },
  'GOG Håndbold': {
    arenaName: 'Phønix Tag Arena, Gudme',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
    lightingPreset: 'warm_amber',
    features: { standingTerrace: true },
  },
  'Bjerringbro-Silkeborg': {
    arenaName: 'JYSK arena, Silkeborg',
    interiorId: 'continental_brutalist',
    designId: 'scandi_mint',
  },
  'Skjern Håndbold': {
    arenaName: 'Skjern Bank Arena, Skjern',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'Fredericia HK': {
    arenaName: 'Middelfart Sparekasse Arena, Fredericia',
    interiorId: 'hexenkessel_cauldron',
    designId: 'terracotta_courtside',
    features: { standingTerrace: true },
  },
  'Mors-Thy Håndbold': {
    arenaName: 'Sparekassen Thy Arena, Nykøbing Mors',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'Ribe-Esbjerg HH': {
    arenaName: 'Blue Water Dokken, Esbjerg',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
  },
  'TTH Holstebro': {
    arenaName: 'Gråkjær Arena, Holstebro',
    interiorId: 'continental_brutalist',
    designId: 'scandi_mint',
  },
  'SønderjyskE Herrer': {
    arenaName: 'Sydjysk Sparekasse Skansen, Sønderborg',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'KIF Kolding': {
    arenaName: 'Sydbank Arena, Kolding',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
  },
  'Skanderborg AGF': {
    arenaName: 'Djurslands Bank Arena, Aarhus',
    interiorId: 'cyber_obsidian_arena',
    designId: 'scandi_mint',
  },
  'Nordsjælland Håndbold': {
    arenaName: 'Royal Stage, Hillerød',
    interiorId: 'cyber_obsidian_arena',
    designId: 'obsidian_pro',
  },
  'TMS Ringsted': {
    arenaName: 'Ringsted Sport Center, Ringsted',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'Grindsted GIF': {
    arenaName: 'MAGION Arena, Grindsted',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  // DEN Tier 2
  'HØJ Elite': {
    arenaName: 'Ølstykke Hallen, Ølstykke',
    interiorId: 'nordic_timber_hall',
    designId: 'scandi_mint',
  },
  'Lemvig-Thyborøn Håndbold': {
    arenaName: 'Jysk Energi Arena, Lemvig',
    interiorId: 'hexenkessel_cauldron',
    designId: 'terracotta_courtside',
  },
  'Skive fH': {
    arenaName: 'BioCirc Arena, Skive',
    interiorId: 'continental_brutalist',
    designId: 'nordic_birch',
  },
  'Aarhus HC': {
    arenaName: 'Aarhus Stadionhal, Aarhus',
    interiorId: 'nordic_timber_hall',
    designId: 'chevron_parquet',
  },
  'HC Midtjylland': {
    arenaName: 'Klink & Jensen Arena, Herning',
    interiorId: 'continental_brutalist',
    designId: 'scandi_mint',
  },
  'HC Odense': {
    arenaName: 'Odense Idrætshal, Odense',
    interiorId: 'mediterranean_palau',
    designId: 'classic_walnut',
  },
  'Team Sydhavsøerne': {
    arenaName: 'Lollands Bank ARENA, Maribo',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'FfI Håndbold': {
    arenaName: 'Arena Nord, Frederikshavn',
    interiorId: 'alpine_glass_pavilion',
    designId: 'scandi_mint',
  },
  'Rækker Mølle Håndbold': {
    arenaName: 'Rækker Mølle Hallen, Skjern',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'Faaborg ØH': {
    arenaName: 'Forum Faaborg, Faaborg',
    interiorId: 'continental_brutalist',
    designId: 'nordic_birch',
  },
  'FIF Håndbold': {
    arenaName: 'Frederiksberg-Hallerne, Frederiksberg',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
  'Roskilde Håndbold': {
    arenaName: 'Roskilde Kongrescenter, Roskilde',
    interiorId: 'continental_brutalist',
    designId: 'scandi_mint',
  },
  'Ajax København': {
    arenaName: 'Bavnehøj Arena, København',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'Otterup HK': {
    arenaName: 'Otterup Idrætscenter, Otterup',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },

  // =========================================================================
  // FRANCE (FRA) — Starligue (16) & Proligue (14)
  // =========================================================================
  'Paris Saint-Germain': {
    arenaName: 'Stade Pierre de Coubertin, Paris',
    interiorId: 'cyber_obsidian_arena',
    designId: 'chevron_parquet',
    lightingPreset: 'cyber_ice',
    boardStyle: 'halo_ring',
    seatColorOverride: '#172554',
    features: { filledCorners: true, centerJumbotron: true },
  },
  'HBC Nantes': {
    arenaName: 'H Arena, Nantes',
    interiorId: 'mediterranean_palau',
    designId: 'championship_gold',
    seatColorOverride: '#3B2667',
    features: { filledCorners: true, centerJumbotron: true },
  },
  'Montpellier HB': {
    arenaName: 'FDI Stadium, Montpellier',
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
    boardStyle: 'jumbotron_cube',
  },
  'Montpellier Handball': {
    arenaName: 'FDI Stadium, Montpellier',
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
    boardStyle: 'jumbotron_cube',
  },
  'USAM Nîmes Gard': {
    arenaName: 'Le Parnasse, Nîmes',
    interiorId: 'mediterranean_palau',
    designId: 'club_heritage',
    lightingPreset: 'warm_amber',
  },
  'Chambéry Savoie HB': {
    arenaName: 'Le Phare, Chambéry',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_gold',
  },
  'Fenix Toulouse HB': {
    arenaName: 'Palais des Sports André-Brouat, Toulouse',
    interiorId: 'mediterranean_palau',
    designId: 'terracotta_courtside',
  },
  "Pays d'Aix UC": {
    arenaName: "Arena du Pays d'Aix, Aix-en-Provence",
    interiorId: 'cyber_obsidian_arena',
    designId: 'obsidian_pro',
    boardStyle: 'halo_ring',
  },
  'Limoges Handball': {
    arenaName: 'Palais des Sports de Beaublanc, Limoges',
    interiorId: 'mediterranean_palau',
    designId: 'classic_walnut',
    roofOverride: 'timber_arches',
  },
  'Dunkerque HGL': {
    arenaName: 'Stades de Flandres, Dunkerque',
    interiorId: 'continental_brutalist',
    designId: 'championship_taraflex',
  },
  'Saint-Raphaël VHB': {
    arenaName: 'Palais des Sports JF Krakowski, Saint-Raphaël',
    interiorId: 'alpine_glass_pavilion',
    designId: 'terracotta_courtside',
  },
  "C'Chartres MHB": {
    arenaName: 'Le Colisée, Chartres',
    interiorId: 'cyber_obsidian_arena',
    designId: 'championship_taraflex',
  },
  'Cesson Rennes MHB': {
    arenaName: 'Glaz Arena, Cesson-Sévigné',
    interiorId: 'alpine_glass_pavilion',
    designId: 'obsidian_pro',
  },
  'US Créteil': {
    arenaName: 'Palais des Sports Robert-Oubron, Créteil',
    interiorId: 'continental_brutalist',
    designId: 'championship_taraflex',
  },
  'US Ivry': {
    arenaName: 'Gymnase Auguste-Delaune, Ivry-sur-Seine',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'Tremblay Handball': {
    arenaName: 'Palais des Sports de Tremblay, Tremblay-en-France',
    interiorId: 'continental_brutalist',
    designId: 'championship_gold',
  },
  'Istres Provence HB': {
    arenaName: 'Halle Polyvalente, Istres',
    interiorId: 'mediterranean_palau',
    designId: 'club_heritage',
  },
  // FRA Tier 2
  'Sélestat Alsace HB': {
    arenaName: 'CSI Sélestat, Sélestat',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'Pontault-Combault HB': {
    arenaName: 'Espace Roger Boisramé, Pontault-Combault',
    interiorId: 'continental_brutalist',
    designId: 'championship_gold',
  },
  'Saran Loiret HB': {
    arenaName: "CO'Met Arena, Orléans",
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
  },
  'Dijon Métropole HB': {
    arenaName: 'Palais des Sports Jean-Michel Geoffroy, Dijon',
    interiorId: 'mediterranean_palau',
    designId: 'terracotta_courtside',
  },
  'Grand Nancy HB': {
    arenaName: 'Palais des Sports Jean-Weille, Nancy',
    interiorId: 'mediterranean_palau',
    designId: 'chevron_parquet',
  },
  'JS Cherbourg': {
    arenaName: 'Complexe Sportif Jean-Jaurès, Cherbourg',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'Billère Handball': {
    arenaName: 'Sporting d’Este, Billère',
    interiorId: 'nordic_timber_hall',
    designId: 'championship_taraflex',
  },
  'Frontignan Thau HB': {
    arenaName: 'Salle Henri-Ferrari, Frontignan',
    interiorId: 'hexenkessel_cauldron',
    designId: 'championship_gold',
  },
  'Caen HB': {
    arenaName: 'Palais des Sports Caen la Mer, Caen',
    interiorId: 'alpine_glass_pavilion',
    designId: 'obsidian_pro',
  },
  'Valence Handball': {
    arenaName: 'Palais des Sports Pierre Mendès-France, Valence',
    interiorId: 'mediterranean_palau',
    designId: 'terracotta_courtside',
  },
  'Massy Essonne HB': {
    arenaName: 'Centre Omnisports Pierre-de-Coubertin, Massy',
    interiorId: 'continental_brutalist',
    designId: 'championship_taraflex',
  },
  'Grand Besançon Doubs HB': {
    arenaName: 'Palais des Sports Ghani-Yalouz, Besançon',
    interiorId: 'mediterranean_palau',
    designId: 'club_heritage',
  },
  "Cournon d'Auvergne": {
    arenaName: 'Maison des Sports, Clermont-Ferrand',
    interiorId: 'nordic_timber_hall',
    designId: 'terracotta_courtside',
  },
  'Angers SCO Handball': {
    arenaName: 'Salle Jean-Bouin, Angers',
    interiorId: 'continental_brutalist',
    designId: 'obsidian_pro',
  },

  // =========================================================================
  // SPAIN (ESP) — Liga ASOBAL (16) & División de Honor Plata (14)
  // =========================================================================
  'FC Barcelona': {
    arenaName: 'Palau Blaugrana, Barcelona',
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
    lightingPreset: 'broadcast_white',
    boardStyle: 'jumbotron_cube',
    seatColorOverride: '#1D4ED8',
    apronColorOverride: '#132248',
    features: { filledCorners: true, vipSuites: true, centerJumbotron: true },
  },
  'Barça': {
    arenaName: 'Palau Blaugrana, Barcelona',
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
    lightingPreset: 'broadcast_white',
    boardStyle: 'jumbotron_cube',
    seatColorOverride: '#1D4ED8',
    apronColorOverride: '#132248',
    features: { filledCorners: true, vipSuites: true, centerJumbotron: true },
  },
  'Bidasoa Irun': {
    arenaName: 'Polideportivo Artaleku, Irun',
    interiorId: 'hexenkessel_cauldron',
    designId: 'championship_gold',
    features: { standingTerrace: true },
  },
  'Fraikin BM Granollers': {
    arenaName: "Palau d'Esports de Granollers",
    interiorId: 'mediterranean_palau',
    designId: 'terracotta_courtside',
  },
  'BM Logroño La Rioja': {
    arenaName: 'Palacio de los Deportes de La Rioja, Logroño',
    interiorId: 'alpine_glass_pavilion',
    designId: 'club_heritage',
  },
  'Abanca Ademar León': {
    arenaName: 'Palacio de los Deportes de León',
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
  },
  'Bathco BM Torrelavega': {
    arenaName: 'Pabellón Municipal Vicente Trueba, Torrelavega',
    interiorId: 'hexenkessel_cauldron',
    designId: 'terracotta_courtside',
  },
  'REBI Balonmano Cuenca': {
    arenaName: 'Pabellón Polideportivo El Sargal, Cuenca',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'Recoletas Atlético Valladolid': {
    arenaName: 'Polideportivo Huerta del Rey, Valladolid',
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
  },
  'Ángel Ximénez Puente Genil': {
    arenaName: 'Pabellón Alcalde Miguel Salas, Puente Genil',
    interiorId: 'continental_brutalist',
    designId: 'terracotta_courtside',
  },
  'Bada Huesca': {
    arenaName: 'Palacio Municipal de Deportes de Huesca',
    interiorId: 'alpine_glass_pavilion',
    designId: 'club_heritage',
  },
  'Frigoríficos del Morrazo': {
    arenaName: 'Pavillón Municipal de O Gatañal, Cangas',
    interiorId: 'hexenkessel_cauldron',
    designId: 'championship_taraflex',
    features: { standingTerrace: true },
  },
  'Helvetia Anaitasuna': {
    arenaName: 'Pabellón Anaitasuna, Pamplona',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'TM Benidorm': {
    arenaName: "Palau d'Esports L'Illa de Benidorm",
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
  },
  'Viveros Herol BM Nava': {
    arenaName: 'Pabellón Guerrer@s Naver@s, Nava de la Asunción',
    interiorId: 'hexenkessel_cauldron',
    designId: 'classic_walnut',
  },
  'BM Guadalajara': {
    arenaName: 'Palacio Multiusos de Guadalajara',
    interiorId: 'alpine_glass_pavilion',
    designId: 'terracotta_courtside',
  },
  'UBU San Pablo Burgos': {
    arenaName: 'Polideportivo Municipal El Plantío, Burgos',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  // ESP Tier 2
  'Blendio Sinfín': {
    arenaName: 'Pabellón La Albericia, Santander',
    interiorId: 'continental_brutalist',
    designId: 'championship_taraflex',
  },
  'Fertiberia Puerto Sagunto': {
    arenaName: 'Pabellón Municipal Internúcleos, Puerto de Sagunto',
    interiorId: 'mediterranean_palau',
    designId: 'club_heritage',
  },
  'CD Agustinos Alicante': {
    arenaName: 'Pabellón Colegio San Agustín, Alicante',
    interiorId: 'nordic_timber_hall',
    designId: 'terracotta_courtside',
  },
  'Club Cisne BM': {
    arenaName: 'Pabellón Municipal dos Deportes, Pontevedra',
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
  },
  'Dólmenes Antequera': {
    arenaName: 'Pabellón Municipal Fernando Argüelles, Antequera',
    interiorId: 'mediterranean_palau',
    designId: 'club_heritage',
  },
  'BM Caserío Ciudad Real': {
    arenaName: 'Quijote Arena, Ciudad Real',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_gold',
    features: { vipSuites: true },
  },
  'UD Ibiza Handbol': {
    arenaName: 'Polideportivo Es Pratet, Ibiza',
    interiorId: 'continental_brutalist',
    designId: 'terracotta_courtside',
  },
  'BM Alcobendas': {
    arenaName: 'Pabellón de los Sueños, Alcobendas',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'Valinox Novás': {
    arenaName: 'Pavillón Municipal de O Rosal, O Rosal',
    interiorId: 'hexenkessel_cauldron',
    designId: 'terracotta_courtside',
  },
  'Amenabar Zarautz': {
    arenaName: 'Polideportivo Aritzbatalde, Zarautz',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
  'Handbol Mallorca': {
    arenaName: 'Polideportivo La Salle d’Es Pont d’Inca, Marratxí',
    interiorId: 'mediterranean_palau',
    designId: 'terracotta_courtside',
  },
  'BM Triana': {
    arenaName: 'Centro Deportivo El Paraguas, Sevilla',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'Barça Atlètic': {
    arenaName: 'Ciutat Esportiva Joan Gamper, Sant Joan Despí',
    interiorId: 'cyber_obsidian_arena',
    designId: 'championship_taraflex',
  },
  'Atlética Avilesina': {
    arenaName: 'Complejo Deportivo La Magdalena, Avilés',
    interiorId: 'nordic_timber_hall',
    designId: 'championship_taraflex',
  },

  // =========================================================================
  // SWEDEN (SWE) — Handbollsligan (14) & Allsvenskan (12)
  // =========================================================================
  'IK Sävehof': {
    arenaName: 'Partille Arena, Partille',
    interiorId: 'cyber_obsidian_arena',
    designId: 'championship_gold',
    boardStyle: 'jumbotron_cube',
  },
  'Ystads IF': {
    arenaName: 'Ystad Arena, Ystad',
    interiorId: 'alpine_glass_pavilion',
    designId: 'scandi_mint',
  },
  'IFK Kristianstad': {
    arenaName: 'Kristianstad Arena, Kristianstad',
    interiorId: 'alpine_glass_pavilion',
    designId: 'terracotta_courtside',
    boardStyle: 'halo_ring',
    features: { standingTerrace: true, centerJumbotron: true },
  },
  'Alingsås HK': {
    arenaName: 'Estrad Alingsås, Alingsås',
    interiorId: 'continental_brutalist',
    designId: 'scandi_mint',
  },
  'IFK Skövde': {
    arenaName: 'Arena Skövde, Skövde',
    interiorId: 'continental_brutalist',
    designId: 'championship_taraflex',
  },
  'Hammarby IF': {
    arenaName: 'Eriksdalshallen, Stockholm',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
    lightingPreset: 'warm_amber',
    features: { standingTerrace: true },
  },
  'Önnereds HK': {
    arenaName: 'ÖHK-Hallen, Göteborg',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'HK Malmö': {
    arenaName: 'Baltiska Hallen, Malmö',
    interiorId: 'mediterranean_palau',
    designId: 'obsidian_pro',
  },
  'Eskilstuna Guif': {
    arenaName: 'STIGA Sports Arena, Eskilstuna',
    interiorId: 'alpine_glass_pavilion',
    designId: 'club_heritage',
  },
  'IF Hallby': {
    arenaName: 'Jönköpings Idrottshus, Jönköping',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
  'HF Karlskrona': {
    arenaName: 'Brinova Arena, Karlskrona',
    interiorId: 'cyber_obsidian_arena',
    designId: 'scandi_mint',
  },
  'Amo HK': {
    arenaName: 'Amokabel-Hallen, Alstermo',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'IFK Ystad': {
    arenaName: 'Ystad Arena, Ystad',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'HK Aranäs': {
    arenaName: 'Kungsbacka Sporthall, Kungsbacka',
    interiorId: 'nordic_timber_hall',
    designId: 'scandi_mint',
  },
  // SWE Tier 2
  'Redbergslids IK': {
    arenaName: 'Lisebergshallen, Göteborg',
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
  },
  'LUGI HF': {
    arenaName: 'Sparbanken Skåne Arena, Lund',
    interiorId: 'alpine_glass_pavilion',
    designId: 'club_heritage',
  },
  'HK Varberg': {
    arenaName: 'Arena Varberg, Varberg',
    interiorId: 'continental_brutalist',
    designId: 'scandi_mint',
  },
  'HK Drott': {
    arenaName: 'Halmstad Arena, Halmstad',
    interiorId: 'alpine_glass_pavilion',
    designId: 'obsidian_pro',
  },
  'VästeråsIrsta HF': {
    arenaName: 'Västerås Arena, Västerås',
    interiorId: 'continental_brutalist',
    designId: 'chevron_parquet',
  },
  'Skånela IF': {
    arenaName: 'Vikingahallen, Märsta',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'Tyresö Handboll': {
    arenaName: 'Tyresöhallen, Tyresö',
    interiorId: 'nordic_timber_hall',
    designId: 'championship_gold',
  },
  'Vinslövs HK': {
    arenaName: 'Furuboda Sporthall, Vinslöv',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'Kungälvs HK': {
    arenaName: 'Mimershallen, Kungälv',
    interiorId: 'continental_brutalist',
    designId: 'scandi_mint',
  },
  'IFK Tumba': {
    arenaName: 'Tumba Idrottshus, Tumba',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
  'Anderstorps SK': {
    arenaName: 'Anderstorps Sporthall, Anderstorp',
    interiorId: 'nordic_timber_hall',
    designId: 'terracotta_courtside',
  },
  'Rimbo HK': {
    arenaName: 'Sparbankshallen, Rimbo',
    interiorId: 'hexenkessel_cauldron',
    designId: 'nordic_birch',
  },

  // =========================================================================
  // CROATIA (CRO) — Premijer Liga (16) & 1. HRL (12)
  // =========================================================================
  'RK Zagreb': {
    arenaName: 'Arena Zagreb, Zagreb',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
    boardStyle: 'halo_ring',
    seatColorOverride: '#1E3A8A',
    features: { filledCorners: true, vipSuites: true, centerJumbotron: true },
  },
  'RK Nexe': {
    arenaName: 'Dvorana Kralja Tomislava, Našice',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'MRK Sesvete': {
    arenaName: 'Sportska dvorana Jelkovec, Sesvete',
    interiorId: 'continental_brutalist',
    designId: 'championship_taraflex',
  },
  'RK Poreč': {
    arenaName: 'SRC Veli Jože, Poreč',
    interiorId: 'mediterranean_palau',
    designId: 'terracotta_courtside',
  },
  'HRK Gorica': {
    arenaName: 'Gradska sportska dvorana Velika Gorica',
    interiorId: 'continental_brutalist',
    designId: 'championship_taraflex',
  },
  'GRK Varaždin': {
    arenaName: 'Arena Varaždin, Varaždin',
    interiorId: 'alpine_glass_pavilion',
    designId: 'bundesliga_navy',
  },
  'RK Zamet': {
    arenaName: 'Centar Zamet, Rijeka',
    interiorId: 'cyber_obsidian_arena',
    designId: 'obsidian_pro',
  },
  'RK Dubrava': {
    arenaName: 'ŠD Dubrava, Zagreb',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'MRK Čakovec': {
    arenaName: 'Dvorana Graditeljske škole, Čakovec',
    interiorId: 'continental_brutalist',
    designId: 'classic_walnut',
  },
  'HRK Karlovac': {
    arenaName: 'ŠSD Mladost, Karlovac',
    interiorId: 'mediterranean_palau',
    designId: 'chevron_parquet',
  },
  'RK Metković': {
    arenaName: 'Gradska sportska dvorana Metković',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'MRK Trogir': {
    arenaName: 'Sportska dvorana Vinko Kandija, Trogir',
    interiorId: 'mediterranean_palau',
    designId: 'terracotta_courtside',
  },
  'RK Ribola Kaštela': {
    arenaName: 'GD Sokolana, Kaštel Sućurac',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'RK Rudar Rude': {
    arenaName: 'Sportska dvorana Rude, Samobor',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
  'RK Osijek': {
    arenaName: 'Dvorana Gradski vrt, Osijek',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
  },
  'RK Moslavina': {
    arenaName: 'Sportski centar Kutina, Kutina',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  // CRO Tier 2
  'RK Split': {
    arenaName: 'Spaladium Arena, Split',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
  },
  'MRK Umag': {
    arenaName: 'Dvorana Stella Maris, Umag',
    interiorId: 'mediterranean_palau',
    designId: 'terracotta_courtside',
  },
  'RK Ardiaei': {
    arenaName: 'Školska sportska dvorana Mlini, Župa dubrovačka',
    interiorId: 'mediterranean_palau',
    designId: 'championship_gold',
  },
  'RK Zadar 1954': {
    arenaName: 'Dvorana Krešimir Ćosić, Zadar',
    interiorId: 'cyber_obsidian_arena',
    designId: 'championship_taraflex',
  },
  'RK Đakovo': {
    arenaName: 'Gradska nastavno-sportska dvorana Đakovo',
    interiorId: 'continental_brutalist',
    designId: 'classic_walnut',
  },
  'RK Sisak': {
    arenaName: 'SD Brezovica, Sisak',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'MRK Kozala': {
    arenaName: 'Dvorana Dinko Lukarić, Rijeka',
    interiorId: 'hexenkessel_cauldron',
    designId: 'terracotta_courtside',
  },
  'RK Maksimir Pastela': {
    arenaName: 'ŠD MIOC, Zagreb',
    interiorId: 'continental_brutalist',
    designId: 'chevron_parquet',
  },
  'RK Senj': {
    arenaName: 'Športska dvorana Robert Barbić-Beli, Senj',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'RK Rovinj': {
    arenaName: 'Dvorana Valbruna, Rovinj',
    interiorId: 'mediterranean_palau',
    designId: 'terracotta_courtside',
  },
  'MRK Vidovec': {
    arenaName: 'Školska dvorana Vidovec, Vidovec',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'RK Požega': {
    arenaName: 'Sportska dvorana Tomislav Pirc, Požega',
    interiorId: 'continental_brutalist',
    designId: 'championship_taraflex',
  },

  // =========================================================================
  // PORTUGAL (POR) — Andebol 1 (12) & Divisão de Honra (12)
  // =========================================================================
  'Sporting CP': {
    arenaName: 'Pavilhão João Rocha, Lisboa',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
    boardStyle: 'jumbotron_cube',
    features: { filledCorners: true, standingTerrace: true },
  },
  'FC Porto': {
    arenaName: 'Dragão Arena, Porto',
    interiorId: 'cyber_obsidian_arena',
    designId: 'championship_taraflex',
    boardStyle: 'halo_ring',
    seatColorOverride: '#1D4ED8',
    features: { filledCorners: true, centerJumbotron: true },
  },
  'SL Benfica': {
    arenaName: 'Pavilhão da Luz Nº 2, Lisboa',
    interiorId: 'mediterranean_palau',
    designId: 'terracotta_courtside',
    seatColorOverride: '#991B1B',
    features: { filledCorners: true, vipSuites: true },
  },
  'ABC Braga': {
    arenaName: 'Pavilhão Flávio Sá Leite, Braga',
    interiorId: 'hexenkessel_cauldron',
    designId: 'championship_gold',
  },
  'Águas Santas': {
    arenaName: 'Pavilhão da Associação Atlética de Águas Santas',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'Marítimo da Madeira': {
    arenaName: 'Pavilhão do Marítimo, Funchal',
    interiorId: 'mediterranean_palau',
    designId: 'club_heritage',
  },
  'CF Os Belenenses': {
    arenaName: 'Pavilhão Acácio Rosa, Lisboa',
    interiorId: 'nordic_timber_hall',
    designId: 'championship_taraflex',
  },
  'Póvoa AC': {
    arenaName: 'Pavilhão Municipal da Póvoa de Varzim',
    interiorId: 'continental_brutalist',
    designId: 'terracotta_courtside',
  },
  'Artística de Avanca': {
    arenaName: 'Pavilhão Comendador Adelino Dias Costa, Avanca',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
  'Vitória SC': {
    arenaName: 'Pavilhão Unidade Vimaranense, Guimarães',
    interiorId: 'hexenkessel_cauldron',
    designId: 'obsidian_pro',
  },
  'FC Gaia': {
    arenaName: 'Pavilhão FC Gaia, Vila Nova de Gaia',
    interiorId: 'continental_brutalist',
    designId: 'chevron_parquet',
  },
  'Vitória FC': {
    arenaName: 'Pavilhão Antoine Velge, Setúbal',
    interiorId: 'mediterranean_palau',
    designId: 'club_heritage',
  },
  // POR Tier 2
  'Boavista FC': {
    arenaName: 'Pavilhão Escola Irene Lisboa, Porto',
    interiorId: 'cyber_obsidian_arena',
    designId: 'obsidian_pro',
  },
  'São Bernardo': {
    arenaName: 'Pavilhão Gimnodesportivo de São Bernardo, Aveiro',
    interiorId: 'nordic_timber_hall',
    designId: 'championship_taraflex',
  },
  'Boa-Hora FC': {
    arenaName: 'Pavilhão Fernando Tavares, Lisboa',
    interiorId: 'continental_brutalist',
    designId: 'terracotta_courtside',
  },
  'AD Sanjoanense': {
    arenaName: 'Pavilhão Travessas, São João da Madeira',
    interiorId: 'mediterranean_palau',
    designId: 'obsidian_pro',
  },
  'Alto do Moinho': {
    arenaName: 'Pavilhão Alto do Moinho, Corroios',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'Xico Andebol': {
    arenaName: 'Pavilhão Desportivo Francisco Holanda, Guimarães',
    interiorId: 'hexenkessel_cauldron',
    designId: 'championship_gold',
  },
  'AC Fafe': {
    arenaName: 'Pavilhão Municipal de Fafe',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
  'Académico de Viseu': {
    arenaName: 'Pavilhão Cidade de Viseu',
    interiorId: 'mediterranean_palau',
    designId: 'obsidian_pro',
  },
  'Nazaré Dom Fuas': {
    arenaName: 'Pavilhão Municipal da Nazaré',
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
  },
  'GC Santo Tirso': {
    arenaName: 'Pavilhão Municipal de Santo Tirso',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'Almada AC': {
    arenaName: 'Pavilhão Adelino Moura, Almada',
    interiorId: 'nordic_timber_hall',
    designId: 'terracotta_courtside',
  },
  'Vela de Tavira': {
    arenaName: 'Pavilhão Municipal Dr. Eduardo Mansinho, Tavira',
    interiorId: 'mediterranean_palau',
    designId: 'terracotta_courtside',
  },

  // =========================================================================
  // NORWAY (NOR) — REMA 1000-ligaen (14) & 1. Divisjon (12)
  // =========================================================================
  'Kolstad Håndball': {
    arenaName: 'Trondheim Spektrum, Trondheim',
    interiorId: 'alpine_glass_pavilion',
    designId: 'scandi_mint',
    boardStyle: 'halo_ring',
    seatColorOverride: '#991B1B',
    features: { filledCorners: true, vipSuites: true, centerJumbotron: true },
  },
  'Elverum Håndball': {
    arenaName: 'Terningen Arena, Elverum',
    interiorId: 'hexenkessel_cauldron',
    designId: 'obsidian_pro',
    features: { standingTerrace: true },
  },
  'Drammen HK': {
    arenaName: 'Drammenshallen, Drammen',
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
  },
  'Runar Sandefjord': {
    arenaName: 'Runarhallen, Sandefjord',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'ØIF Arendal': {
    arenaName: 'Sparebanken Sør Amfi, Arendal',
    interiorId: 'alpine_glass_pavilion',
    designId: 'club_heritage',
  },
  'Nærbø IL': {
    arenaName: 'Sparebanken Vest Arena, Nærbø',
    interiorId: 'hexenkessel_cauldron',
    designId: 'scandi_mint',
  },
  'Bergen Håndball': {
    arenaName: 'Haukelandshallen, Bergen',
    interiorId: 'continental_brutalist',
    designId: 'championship_taraflex',
  },
  'Haslum HK': {
    arenaName: 'Nadderud Arena, Bekkestua',
    interiorId: 'cyber_obsidian_arena',
    designId: 'club_heritage',
  },
  'Halden Topphåndball': {
    arenaName: 'Halden Arena, Halden',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'Kristiansand Topphåndball': {
    arenaName: 'Aquarama Idrettshall, Kristiansand',
    interiorId: 'cyber_obsidian_arena',
    designId: 'scandi_mint',
  },
  'Bækkelaget Håndball Elite': {
    arenaName: 'Nordstrand Arena, Oslo',
    interiorId: 'continental_brutalist',
    designId: 'championship_gold',
  },
  'Sandnes HK': {
    arenaName: 'Sandneshallen, Sandnes',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'Follo HK': {
    arenaName: 'Stil Arena, Langhus',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'Fjellhammer IL': {
    arenaName: 'Lørenskoghallen, Lørenskog',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  // NOR Tier 2
  'Viking TIF': {
    arenaName: 'Haukelandshallen, Bergen',
    interiorId: 'continental_brutalist',
    designId: 'obsidian_pro',
  },
  'Ryger Stavanger': {
    arenaName: 'Stavanger Idrettshall, Stavanger',
    interiorId: 'alpine_glass_pavilion',
    designId: 'scandi_mint',
  },
  'Sandefjord Håndball': {
    arenaName: 'Jotunhallen, Sandefjord',
    interiorId: 'nordic_timber_hall',
    designId: 'championship_taraflex',
  },
  'Falk Horten': {
    arenaName: 'Holtanhallen, Horten',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
  'Melhus IL': {
    arenaName: 'Melhushallen, Melhus',
    interiorId: 'continental_brutalist',
    designId: 'nordic_birch',
  },
  'Bodø HK': {
    arenaName: 'Bodø Spektrum, Bodø',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_gold',
  },
  'Charlottenlund SK': {
    arenaName: 'CSK Varmbo Arena, Trondheim',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'OSI Håndball': {
    arenaName: 'Domus Athletica, Oslo',
    interiorId: 'continental_brutalist',
    designId: 'chevron_parquet',
  },
  'Grenland Topphåndball': {
    arenaName: 'Skienshallen, Skien',
    interiorId: 'mediterranean_palau',
    designId: 'scandi_mint',
  },
  'Tromsø HK': {
    arenaName: 'Tromsøhallen, Tromsø',
    interiorId: 'nordic_timber_hall',
    designId: 'scandi_mint',
    lightingPreset: 'cyber_ice',
  },
  'HK Herulf Moss': {
    arenaName: 'Mossehallen, Moss',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'Urædd Håndball': {
    arenaName: 'Porsgrunn Arena, Porsgrunn',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },

  // =========================================================================
  // HUNGARY (HUN) — NB I (14) & NB I/B (12)
  // =========================================================================
  'Veszprém KC': {
    arenaName: 'Veszprém Aréna, Veszprém',
    interiorId: 'hexenkessel_cauldron',
    designId: 'terracotta_courtside',
    boardStyle: 'jumbotron_cube',
    seatColorOverride: '#991B1B',
    features: { filledCorners: true, standingTerrace: true, centerJumbotron: true },
  },
  'Telekom Veszprém': {
    arenaName: 'Veszprém Aréna, Veszprém',
    interiorId: 'hexenkessel_cauldron',
    designId: 'terracotta_courtside',
    boardStyle: 'jumbotron_cube',
    seatColorOverride: '#991B1B',
    features: { filledCorners: true, standingTerrace: true, centerJumbotron: true },
  },
  'OTP Bank - Pick Szeged': {
    arenaName: 'PICK Aréna, Szeged',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
    lightingPreset: 'broadcast_white',
    boardStyle: 'halo_ring',
    seatColorOverride: '#1E40AF',
    features: { filledCorners: true, vipSuites: true, centerJumbotron: true },
  },
  'Pick Szeged': {
    arenaName: 'PICK Aréna, Szeged',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
    lightingPreset: 'broadcast_white',
    boardStyle: 'halo_ring',
    seatColorOverride: '#1E40AF',
    features: { filledCorners: true, vipSuites: true, centerJumbotron: true },
  },
  'MOL Tatabánya KC': {
    arenaName: 'Tatabányai Multifunkcionális Csarnok, Tatabánya',
    interiorId: 'cyber_obsidian_arena',
    designId: 'championship_taraflex',
    boardStyle: 'halo_ring',
  },
  'Ferencvárosi TC': {
    arenaName: 'Elek Gyula Aréna, Budapest',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'Balatonfüredi KSE': {
    arenaName: 'Balaton Szabadidő és Konferencia Központ, Balatonfüred',
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
  },
  'HE-DO B. Braun Gyöngyös': {
    arenaName: 'Dr. Fejes András Sportcsarnok, Gyöngyös',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'Csurgói KK': {
    arenaName: 'Sótonyi László Sportcsarnok, Csurgó',
    interiorId: 'nordic_timber_hall',
    designId: 'terracotta_courtside',
  },
  'Dabas KC': {
    arenaName: 'OBO Aréna, Dabas',
    interiorId: 'continental_brutalist',
    designId: 'championship_gold',
  },
  'Sport36-Komló': {
    arenaName: 'Komlói Városi Sportcsarnok, Komló',
    interiorId: 'hexenkessel_cauldron',
    designId: 'classic_walnut',
  },
  'NEKA': {
    arenaName: 'NEKA Sportcsarnok, Balatonboglár',
    interiorId: 'cyber_obsidian_arena',
    designId: 'championship_taraflex',
  },
  'Budakalász KZRT': {
    arenaName: 'Budakalászi Sportcsarnok, Budakalász',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'PLER-Budapest': {
    arenaName: 'BUD Aréna, Budapest',
    interiorId: 'continental_brutalist',
    designId: 'obsidian_pro',
  },
  'ETO University HT': {
    arenaName: 'Magvassy Mihály Sportcsarnok, Győr',
    interiorId: 'alpine_glass_pavilion',
    designId: 'club_heritage',
  },
  'QHB Eger': {
    arenaName: 'Kemény Ferenc Sportcsarnok, Eger',
    interiorId: 'mediterranean_palau',
    designId: 'terracotta_courtside',
  },
  // HUN Tier 2
  'Veszprém FA': {
    arenaName: 'Március 15. Sportcsarnok, Veszprém',
    interiorId: 'nordic_timber_hall',
    designId: 'terracotta_courtside',
  },
  'Ceglédi KKSE': {
    arenaName: 'Gál József Sportcsarnok, Cegléd',
    interiorId: 'continental_brutalist',
    designId: 'championship_gold',
  },
  'Békési FKC': {
    arenaName: 'Békési Városi Sportcsarnok, Békés',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
  'DEAC': {
    arenaName: 'DESOK Sportcsarnok, Debrecen',
    interiorId: 'continental_brutalist',
    designId: 'obsidian_pro',
  },
  'Százhalombattai KE': {
    arenaName: 'Százhalombattai Városi Szabadidőközpont',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'Tatai AC': {
    arenaName: 'Güntner Aréna Városi Sportcsarnok, Tata',
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
  },
  'Szigetszentmiklósi KSK': {
    arenaName: 'Szigetszentmiklósi Városi Sportcsarnok',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'Salgótarjáni SKC': {
    arenaName: 'Salgótarjáni Városi Sportcsarnok',
    interiorId: 'hexenkessel_cauldron',
    designId: 'obsidian_pro',
  },
  'Vecsés SE': {
    arenaName: 'Vecsési Városi Sportcsarnok, Vecsés',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'Mezőkövesdi KC': {
    arenaName: 'Mezőkövesdi Városi Sportcsarnok',
    interiorId: 'continental_brutalist',
    designId: 'championship_gold',
  },
  'Ózdi KC': {
    arenaName: 'Marosi István Városi Sportcsarnok, Ózd',
    interiorId: 'hexenkessel_cauldron',
    designId: 'terracotta_courtside',
  },
  'Ajka KSE': {
    arenaName: 'Ajkai Városi Sportcentrum, Ajka',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },

  // =========================================================================
  // ICELAND (ISL) — Olís-deildin (12) & Grill 66 deildin (10)
  // =========================================================================
  'Valur': {
    arenaName: 'N1-höllin Hlíðarenda, Reykjavík',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
    features: { standingTerrace: true },
  },
  'FH': {
    arenaName: 'Kaplakriki, Hafnarfjörður',
    interiorId: 'nordic_timber_hall',
    designId: 'obsidian_pro',
  },
  'Haukar': {
    arenaName: 'Ásvellir, Hafnarfjörður',
    interiorId: 'continental_brutalist',
    designId: 'terracotta_courtside',
  },
  'ÍBV': {
    arenaName: 'Íþróttamiðstöðin Vestmannaeyjum',
    interiorId: 'hexenkessel_cauldron',
    designId: 'scandi_mint',
    lightingPreset: 'cyber_ice',
  },
  'Afturelding': {
    arenaName: 'Varmá, Mosfellsbær',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'Fram': {
    arenaName: 'Lambhagahöllin, Reykjavík',
    interiorId: 'cyber_obsidian_arena',
    designId: 'championship_taraflex',
  },
  'Stjarnan': {
    arenaName: 'TM-höllin, Garðabær',
    interiorId: 'continental_brutalist',
    designId: 'championship_taraflex',
  },
  'KA': {
    arenaName: 'KA-heimilið, Akureyri',
    interiorId: 'nordic_timber_hall',
    designId: 'championship_gold',
  },
  'Grótta': {
    arenaName: 'Hertz-höllin, Seltjarnarnes',
    interiorId: 'nordic_timber_hall',
    designId: 'scandi_mint',
  },
  'HK': {
    arenaName: 'Kórinn, Kópavogur',
    interiorId: 'alpine_glass_pavilion',
    designId: 'club_heritage',
  },
  'Selfoss': {
    arenaName: 'Set-höllin, Selfoss',
    interiorId: 'hexenkessel_cauldron',
    designId: 'terracotta_courtside',
  },
  'Hörður': {
    arenaName: 'Torfnes, Ísafjörður',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  // ISL Tier 2
  'Víkingur': {
    arenaName: 'Víkin, Reykjavík',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'Þór': {
    arenaName: 'Íþróttahöllin á Akureyri, Akureyri',
    interiorId: 'continental_brutalist',
    designId: 'terracotta_courtside',
  },
  'Fjölnir': {
    arenaName: 'Dalhús, Reykjavík',
    interiorId: 'nordic_timber_hall',
    designId: 'championship_gold',
  },
  'KR': {
    arenaName: 'DHL-höllin, Reykjavík',
    interiorId: 'nordic_timber_hall',
    designId: 'obsidian_pro',
  },
  'ÍR': {
    arenaName: 'Skógarsel, Reykjavík',
    interiorId: 'continental_brutalist',
    designId: 'scandi_mint',
  },
  'Kári': {
    arenaName: 'Jaðarsbakkar, Akranes',
    interiorId: 'nordic_timber_hall',
    designId: 'championship_gold',
  },
  'Berserkir': {
    arenaName: 'Víkin, Reykjavík',
    interiorId: 'continental_brutalist',
    designId: 'classic_walnut',
  },
  'Hvíti riddarinn': {
    arenaName: 'Varmá, Mosfellsbær',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'Mílan': {
    arenaName: 'Iða, Selfoss',
    interiorId: 'nordic_timber_hall',
    designId: 'terracotta_courtside',
  },
  'Vængir Júpiters': {
    arenaName: 'Egilshöll, Reykjavík',
    interiorId: 'cyber_obsidian_arena',
    designId: 'scandi_mint',
  },

  // =========================================================================
  // POLAND (POL) — ORLEN Superliga (14) & Liga Centralna (14)
  // =========================================================================
  'Industria Kielce': {
    arenaName: 'Hala Legionów, Kielce',
    interiorId: 'hexenkessel_cauldron',
    designId: 'championship_gold',
    boardStyle: 'jumbotron_cube',
    seatColorOverride: '#1E3A8A',
    features: { filledCorners: true, standingTerrace: true, centerJumbotron: true },
  },
  'ORLEN Wisła Płock': {
    arenaName: 'ORLEN Arena, Płock',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
    lightingPreset: 'broadcast_white',
    boardStyle: 'halo_ring',
    seatColorOverride: '#1E40AF',
    features: { filledCorners: true, vipSuites: true, centerJumbotron: true },
  },
  'Orlen Wisła Płock': {
    arenaName: 'ORLEN Arena, Płock',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
    lightingPreset: 'broadcast_white',
    boardStyle: 'halo_ring',
    seatColorOverride: '#1E40AF',
    features: { filledCorners: true, vipSuites: true, centerJumbotron: true },
  },
  'Górnik Zabrze': {
    arenaName: 'Hala Pogoń, Zabrze',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'KGHM Chrobry Głogów': {
    arenaName: 'Hala Widowiskowo-Sportowa im. Ryszarda Matuszaka, Głogów',
    interiorId: 'continental_brutalist',
    designId: 'terracotta_courtside',
  },
  'KS Azoty-Puławy': {
    arenaName: 'Hala Grupa Azoty Arena, Puławy',
    interiorId: 'cyber_obsidian_arena',
    designId: 'championship_taraflex',
  },
  'Rebud KPR Ostrovia': {
    arenaName: '3mk Arena Ostrów, Ostrów Wielkopolski',
    interiorId: 'alpine_glass_pavilion',
    designId: 'club_heritage',
  },
  'Energa MMTS Kwidzyn': {
    arenaName: 'Kompleks Widowiskowo-Sportowy, Kwidzyn',
    interiorId: 'continental_brutalist',
    designId: 'terracotta_courtside',
  },
  'Corotop Gwardia Opole': {
    arenaName: 'Stegu Arena, Opole',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
  },
  'Energa MKS Kalisz': {
    arenaName: 'Arena Kalisz, Kalisz',
    interiorId: 'cyber_obsidian_arena',
    designId: 'obsidian_pro',
  },
  'Piotrkowianin Piotrków': {
    arenaName: 'Hala Relax, Piotrków Trybunalski',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
  'KGHM Zagłębie Lubin': {
    arenaName: 'Hala RCS, Lubin',
    interiorId: 'alpine_glass_pavilion',
    designId: 'terracotta_courtside',
  },
  'Grupa Azoty Unia Tarnów': {
    arenaName: 'Arena Jaskółka Tarnów, Tarnów',
    interiorId: 'cyber_obsidian_arena',
    designId: 'championship_taraflex',
  },
  'Zepter KPR Legionowo': {
    arenaName: 'Arena Legionowo, Legionowo',
    interiorId: 'continental_brutalist',
    designId: 'championship_gold',
  },
  'WKS Śląsk Wrocław': {
    arenaName: 'Hala Orbita, Wrocław',
    interiorId: 'mediterranean_palau',
    designId: 'club_heritage',
  },
  // POL Tier 2
  'Padwa Zamość': {
    arenaName: 'Hala OSiR Zamość, Zamość',
    interiorId: 'continental_brutalist',
    designId: 'championship_gold',
  },
  'Handball Stal Mielec': {
    arenaName: 'Hala MOSiR Mielec, Mielec',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
  },
  'Sandra SPA Pogoń Szczecin': {
    arenaName: 'Netto Arena, Szczecin',
    interiorId: 'alpine_glass_pavilion',
    designId: 'bundesliga_navy',
    features: { vipSuites: true },
  },
  'Olimpia Piekary Śląskie': {
    arenaName: 'Hala MOSiR Olimpia, Piekary Śląskie',
    interiorId: 'hexenkessel_cauldron',
    designId: 'club_heritage',
  },
  'Siódemka Miedź Legnica': {
    arenaName: 'Hala OSiR im. Dolnośląskich Olimpijczyków, Legnica',
    interiorId: 'continental_brutalist',
    designId: 'championship_taraflex',
  },
  'KPR Fit Dieta Żukowo': {
    arenaName: 'Hala Widowiskowo-Sportowa, Żukowo',
    interiorId: 'nordic_timber_hall',
    designId: 'nordic_birch',
  },
  'Jurand Ciechanów': {
    arenaName: 'Hala MOSiR, Ciechanów',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'AZS AWF Biała Podlaska': {
    arenaName: 'Hala ZWWF, Biała Podlaska',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
  'WKS Grunwald Poznań': {
    arenaName: 'Hala Sportowa Grunwald, Poznań',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'Anilana Łódź': {
    arenaName: 'Hala Anilana, Łódź',
    interiorId: 'continental_brutalist',
    designId: 'terracotta_courtside',
  },
  'Nielba Wągrowiec': {
    arenaName: 'Hala OSiR Wągrowiec, Wągrowiec',
    interiorId: 'hexenkessel_cauldron',
    designId: 'championship_gold',
  },
  'Zagłębie Sosnowiec': {
    arenaName: 'Hala Widowiskowo-Sportowa Żeromskiego, Sosnowiec',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'SMS ZPRP I Kielce': {
    arenaName: 'Hala SMS ZPRP Kielce, Kielce',
    interiorId: 'nordic_timber_hall',
    designId: 'championship_taraflex',
  },
  'E.Link Gwardia Koszalin': {
    arenaName: 'Hala Widowiskowo-Sportowa, Koszalin',
    interiorId: 'mediterranean_palau',
    designId: 'championship_taraflex',
  },

  // =========================================================================
  // AUSTRIA (AUT) — HLA Meisterliga (12)
  // =========================================================================
  'Alpla HC Hard': {
    arenaName: 'Sporthalle am See, Hard',
    interiorId: 'hexenkessel_cauldron',
    designId: 'terracotta_courtside',
    features: { standingTerrace: true },
  },
  'Förthof UHK Krems': {
    arenaName: 'Sporthalle Krems, Krems',
    interiorId: 'nordic_timber_hall',
    designId: 'championship_gold',
  },
  'HC Fivers Margareten': {
    arenaName: 'Sporthalle Margareten, Wien',
    interiorId: 'hexenkessel_cauldron',
    designId: 'obsidian_pro',
  },
  'Fivers Margareten': {
    arenaName: 'Sporthalle Margareten, Wien',
    interiorId: 'hexenkessel_cauldron',
    designId: 'obsidian_pro',
  },
  'Bregenz Handball': {
    arenaName: 'Handball-Arena Rieden-Vorkloster, Bregenz',
    interiorId: 'continental_brutalist',
    designId: 'championship_gold',
  },
  'Handball Tirol': {
    arenaName: 'Osthalle Schwaz, Schwaz',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'BT Füchse Auto Pichler': {
    arenaName: 'Sporthalle Bruck an der Mur',
    interiorId: 'continental_brutalist',
    designId: 'terracotta_courtside',
  },
  'SC kelag Ferlach': {
    arenaName: 'Ballspielhalle Ferlach, Ferlach',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
  'HSG Holding Graz': {
    arenaName: 'Raiffeisen Sportpark Graz, Graz',
    interiorId: 'cyber_obsidian_arena',
    designId: 'championship_taraflex',
  },
  'HSG Bärnbach/Köflach': {
    arenaName: 'Sporthalle Bärnbach, Bärnbach',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'roomz JAGS Vöslau': {
    arenaName: 'Thermenhalle Bad Vöslau, Bad Vöslau',
    interiorId: 'mediterranean_palau',
    designId: 'terracotta_courtside',
  },
  'UHC Hollabrunn': {
    arenaName: 'Weinviertelarena, Hollabrunn',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'Handball Westwien': {
    arenaName: 'BSFZ Südstadt, Maria Enzersdorf',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },

  // =========================================================================
  // SWITZERLAND (SUI) — Quickline Handball League (10)
  // =========================================================================
  'Kadetten Schaffhausen': {
    arenaName: 'BBC Arena, Schaffhausen',
    interiorId: 'alpine_glass_pavilion',
    designId: 'terracotta_courtside',
    boardStyle: 'jumbotron_cube',
    features: { vipSuites: true },
  },
  'HC Kriens-Luzern': {
    arenaName: 'Krauerhalle, Kriens',
    interiorId: 'hexenkessel_cauldron',
    designId: 'championship_taraflex',
  },
  'Pfadi Winterthur': {
    arenaName: 'AXA Arena, Winterthur',
    interiorId: 'cyber_obsidian_arena',
    designId: 'obsidian_pro',
    boardStyle: 'halo_ring',
  },
  'BSV Bern': {
    arenaName: 'Mobiliar Arena, Gümligen',
    interiorId: 'alpine_glass_pavilion',
    designId: 'championship_taraflex',
  },
  'GC Amicitia Zürich': {
    arenaName: 'Saalsporthalle, Zürich',
    interiorId: 'mediterranean_palau',
    designId: 'bundesliga_navy',
  },
  'Wacker Thun': {
    arenaName: 'Sporthalle Lachen, Thun',
    interiorId: 'nordic_timber_hall',
    designId: 'club_heritage',
  },
  'HSC Suhr Aarau': {
    arenaName: 'Schachenhalle, Aarau',
    interiorId: 'continental_brutalist',
    designId: 'championship_gold',
  },
  'TSV St. Otmar St. Gallen': {
    arenaName: 'Sportanlage Kreuzbleiche, St. Gallen',
    interiorId: 'mediterranean_palau',
    designId: 'championship_gold',
  },
  'CS Chênois Genève': {
    arenaName: 'Centre Sportif de Sous-Moulin, Thônex',
    interiorId: 'continental_brutalist',
    designId: 'club_heritage',
  },
  'RTV 1879 Basel': {
    arenaName: 'Rankhof, Basel',
    interiorId: 'nordic_timber_hall',
    designId: 'classic_walnut',
  },
};

function normalizeArenaClubKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/ł/g, 'l')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const NORMALIZED_ARENA_LOOKUP: Record<string, OriginalClubArenaProfile> = Object.fromEntries(
  Object.entries(TIER12_ORIGINAL_ARENAS).map(([name, profile]) => [name.trim().toLowerCase(), profile])
);

const ASCII_ARENA_LOOKUP: Record<string, OriginalClubArenaProfile> = Object.fromEntries(
  Object.entries(TIER12_ORIGINAL_ARENAS).map(([name, profile]) => [normalizeArenaClubKey(name), profile])
);

const ALIAS_TO_CANONICAL_CLUB: Record<string, string> = {
  'dhfk leipzig': 'SC DHfK Leipzig',
  'leipzig': 'SC DHfK Leipzig',
  'flensburg': 'SG Flensburg-Handewitt',
  'sg flensburg': 'SG Flensburg-Handewitt',
  'kiel': 'THW Kiel',
  'magdeburg': 'SC Magdeburg',
  'fuchse': 'Füchse Berlin',
  'berlin': 'Füchse Berlin',
  'barcelona': 'FC Barcelona',
  'barca': 'Barça',
  'psg': 'Paris Saint-Germain',
  'psg handball': 'Paris Saint-Germain',
  'paris saint germain handball': 'Paris Saint-Germain',
  'one veszprem': 'Veszprém KC',
  'one veszprem hc': 'Veszprém KC',
  'veszprem': 'Veszprém KC',
  'otp bank pick szeged': 'OTP Bank - Pick Szeged',
  'szeged': 'Pick Szeged',
  'kielce': 'Industria Kielce',
  'barlinek industria kielce': 'Industria Kielce',
  'wisla plock': 'ORLEN Wisła Płock',
  'aalborg': 'Aalborg Håndbold',
  'erlangen': 'HC Erlangen',
  'stuttgart': 'TVB Stuttgart',
  'hannover': 'TSV Hannover-Burgdorf',
  'hannover burgdorf': 'TSV Hannover-Burgdorf',
  'melsungen': 'MT Melsungen',
  'goppingen': 'Frisch Auf Göppingen',
  'frisch auf goppingen': 'Frisch Auf Göppingen',
  'lemgo': 'TBV Lemgo Lippe',
  'gummersbach': 'VfL Gummersbach',
  'wetzlar': 'HSG Wetzlar',
  'lowen': 'Rhein-Neckar Löwen',
  'rhein neckar lowen': 'Rhein-Neckar Löwen',
};

export function getOriginalClubArenaProfile(
  clubName?: string | null
): OriginalClubArenaProfile | null {
  if (!clubName) return null;
  const exact = TIER12_ORIGINAL_ARENAS[clubName];
  if (exact) return exact;
  const lowered = clubName.trim().toLowerCase();
  if (NORMALIZED_ARENA_LOOKUP[lowered]) return NORMALIZED_ARENA_LOOKUP[lowered];
  const ascii = normalizeArenaClubKey(clubName);
  if (ASCII_ARENA_LOOKUP[ascii]) return ASCII_ARENA_LOOKUP[ascii];
  const aliasTarget = ALIAS_TO_CANONICAL_CLUB[ascii];
  if (aliasTarget && TIER12_ORIGINAL_ARENAS[aliasTarget]) {
    return TIER12_ORIGINAL_ARENAS[aliasTarget];
  }
  return null;
}
