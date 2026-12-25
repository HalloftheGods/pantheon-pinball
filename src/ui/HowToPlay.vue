<script setup lang="ts">
const controls = [
  { action: 'Left flippers', keys: '← or Z', touch: 'Tap left half' },
  { action: 'Right flippers', keys: '→ or /', touch: 'Tap right half' },
  { action: 'Launch', keys: 'Hold Space, let go', touch: 'Hold, let go' },
  { action: 'Nudge', keys: '↑, Q or E', touch: 'Swipe up' },
  { action: 'Pause', keys: 'P or Esc', touch: 'Pause button' },
];
const goals = [
  { name: 'Storm', tone: 'storm', text: 'Bumpers and spinners stir Zeus. Then shoot an orbit.' },
  { name: 'Sun', tone: 'sun', text: 'Ramps and sun targets stir Ra. Then hit the sun disc.' },
  { name: 'Underworld', tone: 'under', text: 'Soul targets stir Hades. Then sink the pit.' },
];
</script>

<template>
  <div class="how">
    <p>Wake all three gods to light Ascension, the four-ball finale. Shoot whatever flashes.</p>
    <dl>
      <div v-for="goal in goals" :key="goal.name" :class="goal.tone">
        <dt>{{ goal.name }}</dt>
        <dd>{{ goal.text }}</dd>
      </div>
    </dl>
    <table>
      <tbody>
        <tr v-for="row in controls" :key="row.action">
          <th scope="row">{{ row.action }}</th>
          <td>{{ row.keys }}</td>
          <td>{{ row.touch }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
