<script setup lang="ts">
// 로그인·비밀번호 변경·재설정이 함께 쓰는 좁은 폼 틀
defineProps<{ title: string }>()
</script>

<template>
  <div class="page page-narrow account">
    <section class="card account-card">
      <header class="account-head">
        <h1 class="page-title">{{ title }}</h1>
        <p v-if="$slots.desc" class="page-desc"><slot name="desc" /></p>
      </header>
      <slot />
    </section>
    <div v-if="$slots.footer" class="account-footer">
      <slot name="footer" />
    </div>
  </div>
</template>

<style scoped>
.account {
  padding-top: var(--sp-12);
}

.account-card {
  display: flex;
  flex-direction: column;
  gap: var(--sp-5);
}

.account-card :deep(.account-form) {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}

.account-card :deep(.account-form .btn) {
  margin-top: var(--sp-2);
}

.account-card :deep(.account-hint) {
  font-size: var(--fs-sm);
  color: var(--text-3);
}

.account-footer {
  margin-top: var(--sp-4);
  text-align: center;
  font-size: var(--fs-sm);
}

.account-footer :deep(a:hover) {
  text-decoration: underline;
}

@media (max-width: 768px) {
  .account {
    padding-top: var(--sp-6);
  }
}
</style>
