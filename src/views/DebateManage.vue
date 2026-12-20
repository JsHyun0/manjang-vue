<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { deleteDebateItem, listDebateAdminItems, type DebateAdminItem } from '@/lib/debates'
import { useAuth } from '@/lib/auth'
import { confirmDialog, toastError } from '@/lib/feedback'
import { useDebateListLayout } from '@/lib/listLayout'
import { useDebateForm } from '@/lib/useDebateForm'
import DebateAdminList from '@/components/debate-manage/DebateAdminList.vue'
import DebateForm from '@/components/debate-manage/DebateForm.vue'

const { isAdmin, isAuthReady } = useAuth()
const { listLayout } = useDebateListLayout()
const route = useRoute()

const debates = ref<DebateAdminItem[]>([])
const loading = ref(true)
const loadError = ref('')
const editorSection = ref<HTMLElement | null>(null)

const loadDebates = async () => {
  if (!isAdmin.value) return
  loading.value = true
  loadError.value = ''
  try {
    debates.value = await listDebateAdminItems()
    applyEditFromQuery()
  } catch (error: any) {
    loadError.value = error?.message || '토론 목록 조회에 실패했습니다.'
    debates.value = []
  } finally {
    loading.value = false
  }
}

const {
  form,
  editingId,
  submitting,
  resetKey,
  addParticipant,
  removeParticipant,
  startEdit: fillFormForEdit,
  resetForm,
  submitForm,
} = useDebateForm({ onSaved: loadDebates })

const startEdit = (debate: DebateAdminItem) => {
  fillFormForEdit(debate)
  void nextTick(() => {
    editorSection.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}

// 토론 목록 화면의 "수정" 링크는 ?edit=<id>로 들어온다
function applyEditFromQuery() {
  const editId = typeof route.query.edit === 'string' ? route.query.edit : ''
  if (!editId) return
  const debate = debates.value.find((item) => item.id === editId)
  if (debate) startEdit(debate)
}

const onSubmit = () => {
  if (!isAdmin.value) return
  void submitForm()
}

const removeDebate = async (id: string) => {
  if (!isAdmin.value) return
  const ok = await confirmDialog({
    title: '이 토론을 삭제할까요?',
    confirmLabel: '삭제',
    danger: true,
  })
  if (!ok) return
  try {
    await deleteDebateItem(id)
    if (editingId.value === id) resetForm()
    await loadDebates()
  } catch (error: any) {
    toastError(error?.message || '삭제 중 오류가 발생했습니다.')
  }
}

onMounted(() => {
  void loadDebates()
})

watch(
  () => route.query.edit,
  () => applyEditFromQuery(),
)
</script>

<template>
  <div class="page">
    <section v-if="!isAuthReady" class="card gate" aria-busy="true">
      <h1 class="section-title">권한 확인 중</h1>
      <p class="gate-desc">잠시만 기다려주세요.</p>
    </section>

    <section v-else-if="!isAdmin" class="card gate">
      <h1 class="section-title">접근 권한이 없습니다</h1>
      <p class="gate-desc">
        관리자 계정으로 로그인한 경우에만 토론 관리 페이지를 사용할 수 있습니다.
      </p>
      <router-link class="btn" to="/record">토론 목록으로 이동</router-link>
    </section>

    <template v-else>
      <header class="page-head">
        <div>
          <h1 class="page-title">토론 관리</h1>
          <p class="page-desc">토론을 등록하고, 기존 토론을 수정하거나 삭제합니다.</p>
        </div>
        <div class="head-actions">
          <button type="button" class="btn" :disabled="loading" @click="loadDebates">
            새로고침
          </button>
          <router-link class="btn" to="/record">토론 목록</router-link>
        </div>
      </header>

      <DebateAdminList
        v-model:layout="listLayout"
        :debates="debates"
        :loading="loading"
        :error="loadError"
        @edit="startEdit"
        @remove="removeDebate"
      />

      <section ref="editorSection" class="card editor">
        <h2 class="section-title editor-title">{{ editingId ? '토론 수정' : '새 토론 생성' }}</h2>
        <DebateForm
          :form="form"
          :editing="!!editingId"
          :submitting="submitting"
          :reset-key="resetKey"
          @submit="onSubmit"
          @reset="resetForm"
          @add-participant="addParticipant"
          @remove-participant="removeParticipant"
        />
      </section>
    </template>
  </div>
</template>

<style scoped>
.gate {
  display: grid;
  justify-items: center;
  gap: var(--sp-3);
  padding: var(--sp-12) var(--sp-4);
  text-align: center;
}

.gate-desc {
  font-size: 14px;
  color: var(--text-2);
}

.head-actions {
  display: flex;
  gap: var(--sp-2);
}

.editor {
  margin-top: var(--sp-4);
  scroll-margin-top: var(--sp-4);
}

.editor-title {
  margin-bottom: var(--sp-5);
}
</style>
