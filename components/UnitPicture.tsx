// @lat: [[lat.md/interface#Interface#The buy panel]]
import React from 'react';
import { Team, UnitType } from '../types';

// The order of the cells in public/units.webp, which scripts/unit-portraits.cjs
// photographs from the game's own models. Change the list, run the script.
export const UNIT_SHEET = [
  UnitType.SOLDIER, UnitType.SNIPER, UnitType.SPECIAL_FORCES, UnitType.FLAMETHROWER, UnitType.MEDIC, UnitType.ENGINEER, UnitType.MORTAR, UnitType.MINE_PERSONAL,
  UnitType.JEEP, UnitType.TRANSPORT, UnitType.TANK, UnitType.MAMMOTH, UnitType.TESLA, UnitType.APC, UnitType.ARTILLERY, UnitType.ROCKET_LAUNCHER, UnitType.ANTI_AIR, UnitType.MINE_TANK, UnitType.OBSTACLE, UnitType.BUNKER, UnitType.GUNBOAT,
  UnitType.HELICOPTER, UnitType.FIGHTER, UnitType.DRONE,
];

/** A photograph of the unit in its team's colours; null for a strike, which has no model to stand still. */
export const UnitPicture: React.FC<{ type: UnitType; team: Team; className?: string }> = ({ type, team, className }) => {
  const i = UNIT_SHEET.indexOf(type);
  if (i < 0) return null;
  return <span aria-hidden="true" data-picture={type} className={`block bg-no-repeat ${className ?? ''}`} style={{
    aspectRatio: '4 / 3', backgroundImage: 'url(units.webp)',
    backgroundSize: `${UNIT_SHEET.length * 100}% 200%`, backgroundPosition: `${i / (UNIT_SHEET.length - 1) * 100}% ${team === Team.WEST ? 0 : 100}%`,
  }} />;
};
