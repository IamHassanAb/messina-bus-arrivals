// The timetable snapshot and what is worked out from it once.
import { ref, shallowRef } from 'vue';
import { describeStops, groupStops } from '../lib/places.js';

export function useTimetable() {
  const timetable = shallowRef(null); // { snapshot, describe, places, placeOf }
  const problem = ref('');

  async function load() {
    problem.value = '';
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/snapshot.json`, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const snapshot = await response.json();
      if (snapshot.format !== 2) throw new Error('unknown data format');
      timetable.value = { snapshot, describe: describeStops(snapshot), ...groupStops(snapshot.stops) };
    } catch (error) {
      problem.value = `The timetable could not be loaded (${error.message}).`;
    }
  }

  return { timetable, problem, load };
}
