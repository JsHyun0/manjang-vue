<script setup lang="ts">
defineEmits<{ select: [mode: 'free' | 'ssu'] }>()

const modes = [
  {
    key: 'free',
    title: '자유토론',
    tag: 'CEDA',
    desc: '교차조사가 추가된 자유 발언이 진행되는 기본 토론 형식',
  },
  {
    key: 'ssu',
    title: 'SSU토론',
    tag: 'SSU',
    desc: '교차조사와 보충질의가 포함된 숭실대의 아카데믹 토론 형식',
  },
] as const
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1 class="page-title">타이머</h1>
        <p class="page-desc">토론 형식을 선택하세요</p>
      </div>
    </header>
    <div class="mode-grid">
      <button
        v-for="mode in modes"
        :key="mode.key"
        type="button"
        class="card mode-card"
        @click="$emit('select', mode.key)"
      >
        <span class="mode-head">
          <span class="mode-title">{{ mode.title }}</span>
          <span class="chip">{{ mode.tag }}</span>
        </span>
        <span class="mode-desc">{{ mode.desc }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.mode-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--sp-4);
}

.mode-card {
  display: grid;
  gap: var(--sp-2);
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--dur-fast) var(--ease),
    background-color var(--dur-fast) var(--ease);
}

.mode-card:hover {
  border-color: var(--line-strong);
}

.mode-card:active {
  background: var(--bg);
}

.mode-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
}

.mode-title {
  font-size: var(--fs-lg);
  font-weight: 700;
  color: var(--text);
}

.mode-desc {
  font-size: 14px;
  color: var(--text-2);
}

@media (max-width: 768px) {
  .mode-grid {
    grid-template-columns: 1fr;
  }
}
</style>
