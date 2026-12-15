<script setup lang="ts">
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import { useToast } from 'primevue/usetoast'
import { useCloudStore } from '../stores/cloud'

const props = defineProps<{ visible: boolean }>()
const emit = defineEmits<{ 'update:visible': [value: boolean] }>()
const visible = computed({
  get: () => props.visible,
  set: (value: boolean) => emit('update:visible', value),
})

const cloud = useCloudStore()
const toast = useToast()
const email = ref('')
const password = ref('')
const syncingManual = ref(false)

const formattedLastSync = computed(() => {
  if (!cloud.lastSyncedAt) return ''
  const date = new Date(cloud.lastSyncedAt)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
})

const syncNow = async () => {
  syncingManual.value = true
  try {
    await cloud.syncNow()
    toast.add({ severity: 'success', summary: 'Синхронізовано', detail: 'Дані збережено у хмарі та оновлено.', life: 2500 })
  } catch {
    toast.add({ severity: 'error', summary: 'Помилка синхронізації', detail: cloud.errorMessage, life: 5000 })
  } finally {
    syncingManual.value = false
  }
}

const signIn = async () => {
  try {
    await cloud.signIn(email.value.trim(), password.value)
    password.value = ''
    toast.add({ severity: 'success', summary: 'Вхід виконано', detail: 'Дані синхронізуються з хмарою.', life: 3000 })
  } catch {
    toast.add({ severity: 'error', summary: 'Не вдалося увійти', detail: cloud.errorMessage, life: 5000 })
  }
}

const signOut = async () => {
  try {
    await cloud.signOut()
    toast.add({ severity: 'info', summary: 'Ви вийшли з облікового запису', life: 2500 })
  } catch {
    toast.add({ severity: 'error', summary: 'Не вдалося вийти', detail: cloud.errorMessage, life: 5000 })
  }
}

const createShareLink = async () => {
  try {
    await cloud.createOrRotateShareLink()
    toast.add({ severity: 'success', summary: 'Посилання створено', life: 2500 })
  } catch {
    toast.add({ severity: 'error', summary: 'Не вдалося створити посилання', detail: cloud.errorMessage, life: 5000 })
  }
}

const revokeShareLink = async () => {
  try {
    await cloud.revokeShareLink()
    toast.add({ severity: 'success', summary: 'Доступ відкликано', life: 2500 })
  } catch {
    toast.add({ severity: 'error', summary: 'Не вдалося відкликати доступ', detail: cloud.errorMessage, life: 5000 })
  }
}

const copyShareLink = async () => {
  if (!cloud.shareUrl) return
  try {
    await navigator.clipboard.writeText(cloud.shareUrl)
    toast.add({ severity: 'success', summary: 'Посилання скопійовано', life: 2500 })
  } catch {
    toast.add({ severity: 'error', summary: 'Не вдалося скопіювати посилання', detail: 'Скопіюйте адресу вручну з поля.', life: 4000 })
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" modal header="Обліковий запис" :style="{ width: 'min(520px, 94vw)' }">
    <form v-if="!cloud.session" class="account-login" @submit.prevent="signIn">
      <p class="section-hint">Увійдіть як власник, щоб редагувати й синхронізувати дані та керувати посиланням для перегляду.</p>
      <div class="form-grid one-column">
        <label>Електронна пошта
          <InputText v-model="email" type="email" autocomplete="username" required fluid />
        </label>
        <label>Пароль
          <InputText v-model="password" type="password" autocomplete="current-password" required fluid />
        </label>
      </div>
      <p v-if="cloud.errorMessage" class="cloud-error">{{ cloud.errorMessage }}</p>
      <div class="backup-actions cloud-actions">
        <Button type="submit" label="Увійти" icon="pi pi-sign-in" :loading="cloud.busy" :disabled="!email.trim() || !password" />
      </div>
    </form>

    <template v-else-if="cloud.mode === 'owner'">
      <div class="cloud-owner-row">
        <div>
          <strong>{{ cloud.session.user.email }}</strong>
          <p class="section-hint cloud-status">
            Синхронізація:
            {{
              cloud.syncStatus === 'syncing'
                ? 'зберігаю…'
                : cloud.syncStatus === 'synced'
                  ? formattedLastSync
                    ? `дані в хмарі актуальні (${formattedLastSync})`
                    : 'дані в хмарі актуальні'
                  : cloud.syncStatus === 'error'
                    ? 'помилка збереження'
                    : 'очікування'
            }}
          </p>
          <p v-if="cloud.errorMessage" class="cloud-error">{{ cloud.errorMessage }}</p>
        </div>
        <div class="cloud-owner-actions">
          <Button
            label="Синхронізувати"
            icon="pi pi-refresh"
            severity="secondary"
            outlined
            size="small"
            :loading="syncingManual || cloud.syncStatus === 'syncing'"
            @click="syncNow"
          />
          <Button label="Вийти" icon="pi pi-sign-out" severity="secondary" text size="small" @click="signOut" />
        </div>
      </div>

      <div class="cloud-share">
        <div>
          <strong>Посилання лише для перегляду</strong>
          <p class="section-hint">Надсилайте це посилання співмешканцям. Вони зможуть переглядати дані, але не редагувати їх.</p>
        </div>
        <div class="backup-actions">
          <Button :label="cloud.shareUrl ? 'Оновити посилання' : 'Створити посилання'" icon="pi pi-link" :loading="cloud.busy" @click="createShareLink" />
          <Button v-if="cloud.shareUrl" label="Скопіювати" icon="pi pi-copy" severity="secondary" @click="copyShareLink" />
          <Button v-if="cloud.shareUrl" label="Відкликати" icon="pi pi-ban" severity="danger" outlined :loading="cloud.busy" @click="revokeShareLink" />
        </div>
        <InputText v-if="cloud.shareUrl" :model-value="cloud.shareUrl" readonly fluid />
        <small v-if="cloud.shareUrl" class="section-hint">Оновлення посилання одразу відкликає попереднє.</small>
      </div>
    </template>

    <div v-else class="account-connect-error">
      <p class="cloud-error">{{ cloud.errorMessage || 'Не вдалося підключитися до хмарного сховища.' }}</p>
      <Button label="Вийти" icon="pi pi-sign-out" severity="secondary" text @click="signOut" />
    </div>
  </Dialog>
</template>
