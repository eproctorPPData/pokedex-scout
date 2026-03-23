"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";

// ─── Types ────────────────────────────────────────────────────────────────────

interface PokemonListItem {
  name: string;
  url: string;
  id: number;
}

interface TypeRelations {
  double_damage_to: { name: string }[];
  double_damage_from: { name: string }[];
  half_damage_from: { name: string }[];
  no_damage_from: { name: string }[];
}

interface PokemonDetail {
  id: number;
  name: string;
  sprites: {
    front_default: string;
    other: { "official-artwork": { front_default: string } };
  };
  types: { type: { name: string } }[];
  stats: { base_stat: number; stat: { name: string } }[];
}

interface TypeAdvantage {
  typeName: string;
  effective: string[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

const TYPE_COLORS: Record<string, string> = {
  normal: "#A8A878", fire: "#F08030", water: "#6890F0", electric: "#F8D030",
  grass: "#78C850", ice: "#98D8D8", fighting: "#C03028", poison: "#A040A0",
  ground: "#E0C068", flying: "#A890F0", psychic: "#F85888", bug: "#A8B820",
  rock: "#B8A038", ghost: "#705898", dragon: "#7038F8", dark: "#705848",
  steel: "#B8B8D0", fairy: "#EE99AC",
};

const TYPES = [
  "normal","fire","water","electric","grass","ice","fighting","poison",
  "ground","flying","psychic","bug","rock","ghost","dragon","dark","steel","fairy",
];

// Attacking type → defending type (only non-1× values stored)
const TYPE_CHART: Record<string, Record<string, number>> = {
  normal:   { rock: 0.5, ghost: 0, steel: 0.5 },
  fire:     { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water:    { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  grass:    { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
  ice:      { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: { normal: 2, ice: 2, rock: 2, dark: 2, steel: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, ghost: 0, fairy: 0.5 },
  poison:   { grass: 2, fairy: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0 },
  ground:   { fire: 2, electric: 2, poison: 2, rock: 2, steel: 2, grass: 0.5, flying: 0, bug: 0.5 },
  flying:   { grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5, electric: 0.5 },
  psychic:  { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug:      { grass: 2, psychic: 2, dark: 2, fire: 0.5, fighting: 0.5, flying: 0.5, ghost: 0.5, steel: 0.5, fairy: 0.5 },
  rock:     { fire: 2, ice: 2, flying: 2, bug: 2, fighting: 0.5, ground: 0.5, steel: 0.5 },
  ghost:    { psychic: 2, ghost: 2, normal: 0, dark: 0.5 },
  dragon:   { dragon: 2, steel: 0.5, fairy: 0 },
  dark:     { psychic: 2, ghost: 2, fighting: 0.5, dark: 0.5, fairy: 0.5 },
  steel:    { ice: 2, rock: 2, fairy: 2, fire: 0.5, water: 0.5, electric: 0.5, steel: 0.5 },
  fairy:    { fighting: 2, dragon: 2, dark: 2, fire: 0.5, poison: 0.5, steel: 0.5 },
};

const STAT_LABELS: Record<string, string> = {
  hp: "HP", attack: "ATK", defense: "DEF",
  "special-attack": "SP.ATK", "special-defense": "SP.DEF", speed: "SPD",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function getPokemonId(url: string): number {
  const parts = url.split("/").filter(Boolean);
  return parseInt(parts[parts.length - 1]);
}

function getSpriteUrl(id: number) {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
}

async function fetchTypeWeaknesses(typeNames: string[]): Promise<{
  weaknesses: string[];
  strongAgainst: TypeAdvantage[];
  resistances: string[];
  immunities: string[];
}> {
  const typeData = await Promise.all(
    typeNames.map((t) => fetch(`https://pokeapi.co/api/v2/type/${t}`).then((r) => r.json()))
  );

  const multipliers: Record<string, number> = {};
  const strongAgainst: TypeAdvantage[] = [];

  for (let i = 0; i < typeData.length; i++) {
    const relations: TypeRelations = typeData[i].damage_relations;
    const effective = relations.double_damage_to.map((t) => t.name);
    if (effective.length > 0) strongAgainst.push({ typeName: typeNames[i], effective });
    for (const t of relations.double_damage_from) multipliers[t.name] = (multipliers[t.name] || 1) * 2;
    for (const t of relations.half_damage_from) multipliers[t.name] = (multipliers[t.name] || 1) * 0.5;
    for (const t of relations.no_damage_from) multipliers[t.name] = 0;
  }

  return {
    weaknesses: Object.entries(multipliers).filter(([, v]) => v > 1).map(([k]) => k),
    strongAgainst,
    resistances: Object.entries(multipliers).filter(([, v]) => v > 0 && v < 1).map(([k]) => k),
    immunities: Object.entries(multipliers).filter(([, v]) => v === 0).map(([k]) => k),
  };
}

// ─── Radar Chart ──────────────────────────────────────────────────────────────

function RadarChart({ stats }: { stats: { name: string; value: number }[] }) {
  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const r = 76;
  const levels = 4;
  const n = stats.length;
  const angles = stats.map((_, i) => (Math.PI * 2 * i) / n - Math.PI / 2);

  const gridPolygons = Array.from({ length: levels }, (_, l) => {
    const ratio = (l + 1) / levels;
    return angles.map((a) => `${cx + r * ratio * Math.cos(a)},${cy + r * ratio * Math.sin(a)}`).join(" ");
  });

  const dataPoints = stats.map((s, i) => {
    const ratio = Math.min(s.value / 255, 1);
    return `${cx + r * ratio * Math.cos(angles[i])},${cy + r * ratio * Math.sin(angles[i])}`;
  }).join(" ");

  return (
    <svg width={size} height={size} className="mx-auto mb-2">
      {gridPolygons.map((pts, i) => (
        <polygon key={i} points={pts} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
      ))}
      {angles.map((a, i) => (
        <line key={i} x1={cx} y1={cy} x2={cx + r * Math.cos(a)} y2={cy + r * Math.sin(a)} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      ))}
      <polygon points={dataPoints} fill="rgba(99,102,241,0.25)" stroke="#818cf8" strokeWidth="2" />
      {stats.map((s, i) => {
        const ratio = Math.min(s.value / 255, 1);
        const x = cx + r * ratio * Math.cos(angles[i]);
        const y = cy + r * ratio * Math.sin(angles[i]);
        return <circle key={i} cx={x} cy={y} r="3" fill="#818cf8" />;
      })}
      {stats.map((s, i) => {
        const labelR = r + 22;
        const x = cx + labelR * Math.cos(angles[i]);
        const y = cy + labelR * Math.sin(angles[i]);
        return (
          <g key={i}>
            <text x={x} y={y - 5} textAnchor="middle" dominantBaseline="middle" fill="#9ca3af" fontSize="9" fontWeight="bold">
              {STAT_LABELS[s.name] || s.name}
            </text>
            <text x={x} y={y + 7} textAnchor="middle" dominantBaseline="middle" fill="white" fontSize="9">
              {s.value}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ─── Type Chart Page ──────────────────────────────────────────────────────────

function TypeChartPage() {
  function getVal(atk: string, def: string): number {
    return TYPE_CHART[atk]?.[def] ?? 1;
  }

  function cellContent(val: number): { bg: string; label: string } {
    if (val === 2)   return { bg: "#166534", label: "2" };
    if (val === 0.5) return { bg: "#7f1d1d", label: "½" };
    if (val === 0)   return { bg: "#0f0f1a", label: "0" };
    return { bg: "#1e1e30", label: "" };
  }

  return (
    <div className="max-w-full px-4 py-6">
      <h2 className="text-xl font-black text-white mb-1">Type Chart</h2>
      <p className="text-gray-400 text-sm mb-3">Attacking type (rows) vs Defending type (columns)</p>
      <div className="flex gap-5 mb-4 text-xs text-gray-300">
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded" style={{ background: "#166534" }} /> 2× super effective
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded" style={{ background: "#7f1d1d" }} /> ½× not very effective
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded border border-white/20" style={{ background: "#0f0f1a" }} /> 0× immune
        </span>
      </div>
      <div className="overflow-x-auto pb-2">
        <table className="border-collapse" style={{ minWidth: "max-content" }}>
          <thead>
            <tr>
              <th className="p-1 text-right pr-3">
                <span className="text-gray-600 text-xs">ATK ↓ / DEF →</span>
              </th>
              {TYPES.map((def) => (
                <th key={def} className="p-0.5" style={{ width: 34 }}>
                  <div
                    className="flex items-center justify-center rounded text-white font-bold"
                    style={{
                      background: TYPE_COLORS[def],
                      fontSize: 8,
                      writingMode: "vertical-rl" as const,
                      transform: "rotate(180deg)",
                      height: 60,
                      width: 26,
                      margin: "0 auto",
                      paddingBottom: 4,
                    }}
                  >
                    {capitalize(def)}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TYPES.map((atk) => (
              <tr key={atk}>
                <td className="pr-2 py-0.5">
                  <div
                    className="text-white text-xs font-bold rounded px-2 py-1 text-center"
                    style={{ background: TYPE_COLORS[atk], minWidth: 72 }}
                  >
                    {capitalize(atk)}
                  </div>
                </td>
                {TYPES.map((def) => {
                  const val = getVal(atk, def);
                  const { bg, label } = cellContent(val);
                  return (
                    <td key={def} className="p-0.5">
                      <div
                        className="flex items-center justify-center rounded text-white font-black"
                        style={{ background: bg, width: 28, height: 26, fontSize: 11 }}
                      >
                        {label}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Pokemon Card ─────────────────────────────────────────────────────────────

function PokemonCard({ pokemon, onClick }: { pokemon: PokemonListItem; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-1 p-3 rounded-xl bg-white/5 border border-white/10 hover:border-white/30 hover:bg-white/10 transition-all duration-150 cursor-pointer group"
    >
      <div className="relative w-16 h-16">
        <Image
          src={getSpriteUrl(pokemon.id)}
          alt={pokemon.name}
          fill
          className="object-contain group-hover:scale-110 transition-transform duration-150"
          unoptimized
        />
      </div>
      <span className="text-xs text-gray-400">#{String(pokemon.id).padStart(3, "0")}</span>
      <span className="text-xs font-semibold text-white">{capitalize(pokemon.name)}</span>
    </button>
  );
}

// ─── Pokemon Detail Panel ─────────────────────────────────────────────────────

function PokemonDetailPanel({ name, onClose }: { name: string; onClose: () => void }) {
  const [data, setData] = useState<PokemonDetail | null>(null);
  const [weaknesses, setWeaknesses] = useState<string[]>([]);
  const [strongAgainst, setStrongAgainst] = useState<TypeAdvantage[]>([]);
  const [resistances, setResistances] = useState<string[]>([]);
  const [immunities, setImmunities] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`https://pokeapi.co/api/v2/pokemon/${name}`)
      .then((r) => r.json())
      .then(async (d: PokemonDetail) => {
        setData(d);
        const typeNames = d.types.map((t) => t.type.name);
        const result = await fetchTypeWeaknesses(typeNames);
        setWeaknesses(result.weaknesses);
        setStrongAgainst(result.strongAgainst);
        setResistances(result.resistances);
        setImmunities(result.immunities);
        setLoading(false);
      });
  }, [name]);

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50" onClick={onClose}>
        <div className="bg-[#1a1a2e] rounded-2xl p-8 text-white">Loading...</div>
      </div>
    );
  }

  if (!data) return null;

  const attack = data.stats.find((s) => s.stat.name === "attack")?.base_stat ?? 0;
  const spAttack = data.stats.find((s) => s.stat.name === "special-attack")?.base_stat ?? 0;
  const defense = data.stats.find((s) => s.stat.name === "defense")?.base_stat ?? 0;
  const spDefense = data.stats.find((s) => s.stat.name === "special-defense")?.base_stat ?? 0;

  const attackerStyle = attack > spAttack ? "Physical" : attack < spAttack ? "Special" : "Balanced";
  const defenseStyle = defense > spDefense ? "Physical bulk" : defense < spDefense ? "Special bulk" : "Balanced";
  const attackerColor = attack > spAttack ? "text-orange-400" : attack < spAttack ? "text-purple-400" : "text-blue-400";
  const defenseColor = defense > spDefense ? "text-orange-400" : defense < spDefense ? "text-purple-400" : "text-blue-400";

  const artwork = data.sprites.other["official-artwork"].front_default || data.sprites.front_default;

  const radarStats = ["hp", "attack", "defense", "special-attack", "special-defense", "speed"].map((sName) => ({
    name: sName,
    value: data.stats.find((s) => s.stat.name === sName)?.base_stat ?? 0,
  }));

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="bg-[#1a1a2e] border border-white/10 rounded-2xl p-6 max-w-md w-full max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <p className="text-gray-400 text-sm">#{String(data.id).padStart(3, "0")}</p>
            <h2 className="text-2xl font-black text-white">{capitalize(data.name)}</h2>
            <div className="flex gap-2 mt-2">
              {data.types.map((t) => (
                <span
                  key={t.type.name}
                  className="px-3 py-1 rounded-full text-xs font-bold text-white uppercase tracking-wider"
                  style={{ background: TYPE_COLORS[t.type.name] || "#888" }}
                >
                  {t.type.name}
                </span>
              ))}
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-xl cursor-pointer">✕</button>
        </div>

        {/* Artwork + Radar side by side */}
        <div className="flex items-center justify-center gap-2 mb-4">
          {artwork && (
            <div className="relative w-28 h-28 flex-shrink-0">
              <Image src={artwork} alt={data.name} fill className="object-contain" unoptimized />
            </div>
          )}
          <RadarChart stats={radarStats} />
        </div>

        {/* Battle Profile */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="bg-white/5 rounded-xl p-3">
            <p className="text-gray-400 text-xs uppercase tracking-wider mb-1">Attacker style</p>
            <p className={`text-base font-black ${attackerColor}`}>{attackerStyle}</p>
            <p className="text-gray-500 text-xs mt-1">ATK {attack} / SP.ATK {spAttack}</p>
          </div>
          <div className="bg-white/5 rounded-xl p-3">
            <p className="text-gray-400 text-xs uppercase tracking-wider mb-1">Defensive bulk</p>
            <p className={`text-base font-black ${defenseColor}`}>{defenseStyle}</p>
            <p className="text-gray-500 text-xs mt-1">DEF {defense} / SP.DEF {spDefense}</p>
          </div>
        </div>

        {/* Weaknesses */}
        {weaknesses.length > 0 && (
          <div className="mb-3">
            <p className="text-gray-400 text-xs uppercase tracking-wider mb-2">Weak to</p>
            <div className="flex flex-wrap gap-2">
              {weaknesses.map((t) => (
                <span key={t} className="px-2.5 py-1 rounded-full text-xs font-bold text-white uppercase" style={{ background: TYPE_COLORS[t] || "#888" }}>
                  {t}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Strong against — split by the Pokémon's own types */}
        {strongAgainst.length > 0 && (
          <div className="mb-3">
            <p className="text-gray-400 text-xs uppercase tracking-wider mb-2">Strong against</p>
            {strongAgainst.map(({ typeName, effective }) => (
              <div key={typeName} className="flex items-start gap-2 mb-2 flex-wrap">
                <span
                  className="px-2.5 py-1 rounded-full text-xs font-bold text-white uppercase flex-shrink-0"
                  style={{ background: TYPE_COLORS[typeName] || "#888" }}
                >
                  {typeName}
                </span>
                <span className="text-gray-500 text-xs mt-1">→</span>
                <div className="flex flex-wrap gap-1.5">
                  {effective.map((t) => (
                    <span key={t} className="px-2.5 py-1 rounded-full text-xs font-bold text-white uppercase" style={{ background: TYPE_COLORS[t] || "#888" }}>
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Resistances */}
        {resistances.length > 0 && (
          <div className="mb-3">
            <p className="text-gray-400 text-xs uppercase tracking-wider mb-2">Resists</p>
            <div className="flex flex-wrap gap-2">
              {resistances.map((t) => (
                <span key={t} className="px-2.5 py-1 rounded-full text-xs font-bold uppercase border" style={{ borderColor: TYPE_COLORS[t] || "#888", color: TYPE_COLORS[t] || "#888" }}>
                  {t}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Immunities */}
        {immunities.length > 0 && (
          <div>
            <p className="text-gray-400 text-xs uppercase tracking-wider mb-2">Immune to</p>
            <div className="flex flex-wrap gap-2">
              {immunities.map((t) => (
                <span key={t} className="px-2.5 py-1 rounded-full text-xs font-bold uppercase bg-gray-800 text-gray-400 line-through">
                  {t}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main App ────────────────────────────────────────────────────────────────

export default function Home() {
  const [activeTab, setActiveTab] = useState<"pokedex" | "typechart">("pokedex");
  const [allPokemon, setAllPokemon] = useState<PokemonListItem[]>([]);
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PokemonListItem[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [filtered, setFiltered] = useState<PokemonListItem[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("https://pokeapi.co/api/v2/pokemon?limit=1025")
      .then((r) => r.json())
      .then((d) => {
        const list: PokemonListItem[] = d.results.map((p: { name: string; url: string }) => ({
          name: p.name, url: p.url, id: getPokemonId(p.url),
        }));
        setAllPokemon(list);
        setFiltered(list);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!query) {
      setSuggestions([]);
      setShowSuggestions(false);
      setFiltered(allPokemon);
      return;
    }
    const q = query.toLowerCase();
    const matches = allPokemon.filter((p) => p.name.startsWith(q));
    setSuggestions(matches.slice(0, 8));
    setShowSuggestions(true);
    setFiltered(matches);
  }, [query, allPokemon]);

  function handleSuggestionClick(pokemon: PokemonListItem) {
    setQuery(pokemon.name);
    setFiltered(allPokemon.filter((p) => p.name.startsWith(pokemon.name.toLowerCase())));
    setShowSuggestions(false);
    inputRef.current?.focus();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") setShowSuggestions(false);
    if (e.key === "Escape") setShowSuggestions(false);
  }

  return (
    <main className="min-h-screen bg-[#0f0f1a] text-white">
      {/* Header */}
      <div className="sticky top-0 z-40 bg-[#0f0f1a]/95 backdrop-blur border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 pt-4 pb-0">
          <h1 className="text-2xl font-black text-center text-white mb-3">
            Emma Sucks at Type matching
          </h1>

          {/* Tabs */}
          <div className="flex border-b border-white/10 -mb-px">
            {(["pokedex", "typechart"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-5 py-2.5 text-sm font-bold transition-colors cursor-pointer border-b-2 ${
                  activeTab === tab
                    ? "border-indigo-400 text-indigo-400"
                    : "border-transparent text-gray-400 hover:text-white"
                }`}
              >
                {tab === "pokedex" ? "Pokédex" : "Type Chart"}
              </button>
            ))}
          </div>

          {/* Search bar — only on Pokédex tab */}
          {activeTab === "pokedex" && (
            <div className="py-3">
              <div className="relative">
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onFocus={() => query && setShowSuggestions(true)}
                  placeholder="Search Pokémon..."
                  className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-white/40 focus:bg-white/15 transition-all"
                />
                {query && (
                  <button
                    onClick={() => { setQuery(""); setShowSuggestions(false); }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white cursor-pointer"
                  >
                    ✕
                  </button>
                )}
                {showSuggestions && suggestions.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-[#1a1a2e] border border-white/20 rounded-xl overflow-hidden z-50 shadow-2xl">
                    {suggestions.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => handleSuggestionClick(p)}
                        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/10 transition-colors cursor-pointer text-left"
                      >
                        <div className="relative w-8 h-8 flex-shrink-0">
                          <Image src={getSpriteUrl(p.id)} alt={p.name} fill className="object-contain" unoptimized />
                        </div>
                        <span className="text-sm font-semibold">{capitalize(p.name)}</span>
                        <span className="text-xs text-gray-500 ml-auto">#{String(p.id).padStart(3, "0")}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {!loading && (
                <p className="text-gray-500 text-xs mt-2">
                  {!query
                    ? `${allPokemon.length} Pokémon`
                    : `${filtered.length} result${filtered.length !== 1 ? "s" : ""} for "${query}"`}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Content */}
      {activeTab === "typechart" ? (
        <TypeChartPage />
      ) : (
        <div className="max-w-4xl mx-auto px-4 py-6">
          {loading ? (
            <div className="flex items-center justify-center py-20 text-gray-400">Loading Pokédex...</div>
          ) : filtered.length === 0 ? (
            <div className="flex items-center justify-center py-20 text-gray-400">
              No Pokémon found for &quot;{query}&quot;
            </div>
          ) : (
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
              {filtered.map((p) => (
                <PokemonCard key={p.id} pokemon={p} onClick={() => setSelected(p.name)} />
              ))}
            </div>
          )}
        </div>
      )}

      {selected && (
        <PokemonDetailPanel name={selected} onClose={() => setSelected(null)} />
      )}
    </main>
  );
}
