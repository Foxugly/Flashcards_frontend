import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { TagModule } from '@openng/optimus-ui/tag';

import { MemberOut } from '../../api';
import { SettingsTab } from './settings-base';

@Component({
  selector: 'app-members-settings',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, ButtonModule, InputTextModule, MessageModule, TagModule],
  template: `
    @if (errorKey(); as key) { <p-message severity="error" [text]="key | transloco" role="alert" /> }
    @if (ctx.collection()?.pending_transfer; as pending) {
      <div class="transfer-pending">
        <span>{{ 'settings.transfer_pending' | transloco: { email: pending.to_email } }}</span>
        <p-button class="transfer-cancel" severity="secondary" [outlined]="true" icon="pi pi-times" [label]="'settings.transfer_cancel' | transloco" [disabled]="busy()" (onClick)="cancelTransfer()" />
      </div>
    }
    <table class="settings-table">
      <tbody>
        @for (m of members(); track m.id) {
          <tr>
            <td>{{ m.email }}</td>
            <td>{{ m.first_name }} {{ m.last_name }}</td>
            <td><p-tag [value]="'roles.' + m.role | transloco" [severity]="m.role === 'owner' ? 'success' : 'info'" /></td>
            <td>
              @if (m.role !== 'owner') {
                @if (!ctx.collection()?.pending_transfer) {
                  <p-button class="member-transfer" icon="pi pi-key" [text]="true" [label]="'settings.transfer' | transloco" [disabled]="busy()" (onClick)="proposeTransfer(m)" />
                }
                <p-button class="member-remove" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="'common.remove' | transloco" (onClick)="remove(m)" />
              }
            </td>
          </tr>
        }
      </tbody>
    </table>
    <form class="settings-inline" (ngSubmit)="add()">
      <label for="member-email">{{ 'settings.add_moderator' | transloco }}</label>
      <input pInputText id="member-email" name="email" type="email" [(ngModel)]="email" />
      <p-button type="submit" class="member-add" severity="success" icon="pi pi-plus" [label]="'common.add' | transloco" [loading]="busy()" />
    </form>
    <small class="meta-hint">{{ 'settings.add_moderator_hint' | transloco }}</small>
  `,
  changeDetection: ChangeDetectionStrategy.Default,
})
export class MembersSettingsComponent extends SettingsTab implements OnInit {
  protected readonly members = signal<MemberOut[]>([]);
  protected email = '';

  ngOnInit(): void {
    this.refresh();
  }

  private refresh(): void {
    this.api.membersList({ slug: this.ctx.slug() }).subscribe((m) => this.members.set(m));
  }

  protected add(): void {
    if (!this.email.trim()) return;
    this.run(this.api.membersCreate({ slug: this.ctx.slug(), emailIn: { email: this.email.trim() } }), () => {
      this.email = '';
      this.refresh();
    }, false);
  }

  protected proposeTransfer(m: MemberOut): void {
    this.ask('settings.transfer_confirm', () =>
      this.run(this.api.transferPropose({ slug: this.ctx.slug(), transferPropose: { member_id: m.id } })),
    );
  }

  protected cancelTransfer(): void {
    this.run(this.api.transferCancel({ slug: this.ctx.slug() }));
  }

  protected remove(m: MemberOut): void {
    this.ask('settings.remove_member_confirm', () =>
      // Reload the collection too: removing the proposed moderator drops the offer (review F2).
      this.run(this.api.membersDestroy({ slug: this.ctx.slug(), memberId: m.id }), () => this.refresh()),
    );
  }
}
