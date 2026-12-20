<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { confirmState, dismissToast, settleConfirm, toasts } from '@/lib/feedback'

const confirmButton = ref<HTMLButtonElement | null>(null)

watch(confirmState, async (state) => {
  if (!state) return
  await nextTick()
  confirmButton.value?.focus()
})
</script>

<template>
  <div class="toast-stack" role="status" aria-live="polite">
    <TransitionGroup name="toast">
      <button
        v-for="item in toasts"
        :key="item.id"
        type="button"
        class="toast"
        :class="`toast-${item.kind}`"
        @click="dismissToast(item.id)"
      >
        {{ item.message }}
      </button>
    </TransitionGroup>
  </div>

  <Transition name="dialog">
    <div
      v-if="confirmState"
      class="dialog-backdrop"
      @click.self="settleConfirm(false)"
      @keydown.esc="settleConfirm(false)"
    >
      <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <h2 id="confirm-title" class="dialog-title">{{ confirmState.title }}</h2>
        <p v-if="confirmState.message" class="dialog-message">{{ confirmState.message }}</p>
        <div class="dialog-actions">
          <button type="button" class="btn" @click="settleConfirm(false)">
            {{ confirmState.cancelLabel ?? '취소' }}
          </button>
          <button
            ref="confirmButton"
            type="button"
            class="btn"
            :class="confirmState.danger ? 'btn-danger' : 'btn-primary'"
            @click="settleConfirm(true)"
          >
            {{ confirmState.confirmLabel ?? '확인' }}
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.toast-stack {
  position: fixed;
  left: 50%;
  bottom: var(--sp-6);
  transform: translateX(-50%);
  z-index: 2000;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-2);
  width: min(420px, calc(100vw - 32px));
  pointer-events: none;
}

.toast {
  pointer-events: auto;
  max-width: 100%;
  padding: var(--sp-3) var(--sp-4);
  border: 0;
  border-radius: var(--r-md);
  background: var(--text);
  color: #fff;
  font-size: 14px;
  line-height: 1.5;
  text-align: left;
  box-shadow: var(--shadow-float);
  cursor: pointer;
}

.toast-error {
  background: var(--negative);
}

.toast-success {
  background: var(--positive);
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity var(--dur-menu) var(--ease),
    transform var(--dur-menu) var(--ease);
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

.dialog-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1900;
  display: grid;
  place-items: center;
  padding: var(--sp-4);
  background: rgba(15, 27, 45, 0.4);
}

.dialog {
  width: min(400px, 100%);
  padding: var(--sp-6);
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--shadow-float);
}

.dialog-title {
  font-size: var(--fs-lg);
}

.dialog-message {
  margin-top: var(--sp-2);
  color: var(--text-2);
  font-size: 14px;
  white-space: pre-line;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--sp-2);
  margin-top: var(--sp-6);
}

.dialog-enter-active,
.dialog-leave-active {
  transition: opacity var(--dur-menu) var(--ease);
}

.dialog-enter-from,
.dialog-leave-to {
  opacity: 0;
}
</style>
