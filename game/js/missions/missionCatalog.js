function getMissionCatalog(terrain) {
  // Single source of truth for the 3 Tidewing T-2 missions using real coordinates from TW.RUNWAY_SITES and terrain.
  const sites = (window.TW && TW.RUNWAY_SITES) || {
    home: { id: 'home', name: 'Bay Strip', number: '07', x: 0, z: 0, y: 7, heading: 70, pitch: 0, length: 600, width: 30 },
    hill: { id: 'hill', name: 'Hill Strip', number: '25', x: 2500, z: 0, y: 52, heading: 250, pitch: 3, length: 600, width: 30 },
  };

  const sampleY = function (x, z, fallback) {
    if (terrain && typeof terrain.heightAt === 'function') {
      return terrain.heightAt(x, z);
    }
    return fallback !== undefined ? fallback : 0;
  };

  // Camar Reef drop zone (southwest island, center around -1273, 1273)
  const dropX = -1240;
  const dropZ = 1290;
  const dropY = Math.max(2, sampleY(dropX, dropZ, 8));

  return [
    {
      id: 1,
      type: 'ringCourse',
      name: 'Ring Run, Harbor Bay',
      shortName: 'Ring Run',
      briefing: 'Test the agility of the Tidewing T-2 through 8 golden rings in sequence over Harbor Bay. Hold cruise speed and finish the course before the 150-second time limit runs out.',
      fuelStart: 100,
      timeLimit: 150,
      rings: [
        { x: 520, y: 62, z: -190, heading: 70, radius: 18 },
        { x: 880, y: 82, z: -260, heading: 95, radius: 18 },
        { x: 1180, y: 102, z: -120, heading: 140, radius: 18 },
        { x: 1200, y: 118, z: 220, heading: 185, radius: 18 },
        { x: 960, y: 108, z: 520, heading: 225, radius: 18 },
        { x: 620, y: 92, z: 660, heading: 260, radius: 18 },
        { x: 280, y: 76, z: 560, heading: 310, radius: 18 },
        { x: 80, y: 66, z: 300, heading: 345, radius: 18 },
      ],
      target: { x: 520, y: 62, z: -190 },
      landingSite: null,
      rewards: { title: 'Harbor Pilot Badge', parTime: 85 },
    },
    {
      id: 2,
      type: 'supplyDrop',
      name: 'Medicine to Coral Island',
      shortName: 'Coral Island',
      briefing: 'Fly southwest to Camar Reef and drop the medicine crate right on the target circle (B key or Space, at least 40 m AGL). Once the crate lands within 25 m, return home and land at Bay Strip.',
      fuelStart: 100,
      timeLimit: 240,
      dropZone: {
        name: 'Camar Reef Drop Zone',
        x: dropX,
        y: dropY,
        z: dropZ,
        radius: 25,
        minDropAltitude: 40,
      },
      target: { x: dropX, y: dropY, z: dropZ },
      landingSite: sites.home,
      rewards: { title: 'Isles Medical Courier', parFuel: 45 },
    },
    {
      id: 3,
      type: 'islandHop',
      name: 'Mail to Hill Strip',
      shortName: 'Hill Strip',
      briefing: 'Carry the evening mailbag from Bay Strip to Hill Strip, 2.5 km east on a 3-degree upslope. The tank is only 55% full, so manage cruise throttle carefully and land smoothly.',
      fuelStart: 55,
      timeLimit: 240,
      target: { x: sites.hill.x, y: sites.hill.y, z: sites.hill.z },
      landingSite: sites.hill,
      rewards: { title: 'Hill Mail Captain', parFuel: 25 },
    },
  ];
}

window.TW = window.TW || {};
TW.getMissionCatalog = getMissionCatalog;
TW.MISSION_CATALOG = getMissionCatalog();
