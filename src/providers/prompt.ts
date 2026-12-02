import { NgbModal } from '@ng-bootstrap/ng-bootstrap'
import { PromptModalComponent } from 'tabby-core'

export async function prompt (ngbModal: NgbModal, text: string, value = ''): Promise<string | null> {
    const modal = ngbModal.open(PromptModalComponent)
    modal.componentInstance.prompt = text
    modal.componentInstance.value = value
    const result = await modal.result.catch(() => null)
    return result?.value?.trim() || null
}
