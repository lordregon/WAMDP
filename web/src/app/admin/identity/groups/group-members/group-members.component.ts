import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { GoeyToastService } from 'goey-toast-angular';
import { PortalSessionService } from '../../services/portal-session.service';
import { UserEntity } from '../../users/models/user.model';
import { UserManagementService } from '../../users/services/user-management.service';
import { ConfirmationModalComponent } from '../../users/components/confirmation-modal/confirmation-modal.component';
import {
  GROUP_TYPE_OPTIONS,
  GroupEntity,
  GroupMember,
  PaginatedGroupMembers
} from '../models/group.model';
import { GroupManagementService } from '../services/group-management.service';

/**
 * A group and its roster (#54): who is in it, who created it, and what you may do to it.
 *
 * The roster is paginated and searchable on the server. Adding members opens a picker over the users of
 * the group's school (people already in the group are marked); the API is all-or-nothing there, so one
 * user outside the school refuses the whole selection and the message names them.
 */
@Component({
  selector: 'app-group-members',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ConfirmationModalComponent],
  templateUrl: './group-members.component.html',
  styleUrls: ['./group-members.component.scss']
})
export class GroupMembersComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly groupService = inject(GroupManagementService);
  private readonly userService = inject(UserManagementService);
  private readonly toast = inject(GoeyToastService);
  readonly session = inject(PortalSessionService);

  readonly typeOptions = GROUP_TYPE_OPTIONS;

  readonly groupId = signal<string>('');
  readonly group = signal<GroupEntity | null>(null);
  readonly members = signal<GroupMember[]>([]);
  readonly totalMembers = signal<number>(0);
  readonly addedLast30Days = signal<number>(0);
  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(10);
  readonly totalPages = signal<number>(1);
  readonly searchTerm = signal<string>('');

  readonly isLoading = signal<boolean>(true);
  readonly isRosterLoading = signal<boolean>(false);
  readonly loadError = signal<string>('');
  readonly rosterError = signal<string>('');

  /** The member pending removal. */
  readonly memberToRemove = signal<GroupMember | null>(null);
  readonly isRemoving = signal<boolean>(false);

  // Add-members picker
  readonly isPickerOpen = signal<boolean>(false);
  readonly candidates = signal<UserEntity[]>([]);
  readonly candidateSearch = signal<string>('');
  readonly isCandidatesLoading = signal<boolean>(false);
  readonly selectedUserIds = signal<Set<string>>(new Set());
  readonly isAdding = signal<boolean>(false);
  readonly pickerError = signal<string>('');

  readonly canManageMembers = computed<boolean>(() => this.session.hasPermission('groups:manage_members'));
  readonly canEdit = computed<boolean>(() => this.session.hasPermission('groups:update'));
  /** The picker needs the users list, which is behind `users:read`. */
  readonly canPickUsers = computed<boolean>(
    () => this.canManageMembers() && this.session.hasPermission('users:read')
  );
  readonly selectedCount = computed<number>(() => this.selectedUserIds().size);

  private searchDebounceTimer?: ReturnType<typeof setTimeout>;
  private candidateDebounceTimer?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.groupId.set(id);
    if (!id) {
      this.loadError.set('No group was selected.');
      this.isLoading.set(false);
      return;
    }
    this.loadGroup();
    this.loadMembers();
  }

  loadGroup(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.groupService.getGroup(this.groupId()).subscribe({
      next: (group) => {
        this.group.set(group);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(this.groupService.extractErrorMessage(error, 'Failed to load this group.'));
        this.isLoading.set(false);
      }
    });
  }

  loadMembers(): void {
    if (this.members().length === 0) {
      this.isLoading.set(true);
    } else {
      this.isRosterLoading.set(true);
    }
    this.rosterError.set('');

    this.groupService
      .getMembers(this.groupId(), { page: this.currentPage(), limit: this.pageSize(), search: this.searchTerm() })
      .subscribe({
        next: (res: PaginatedGroupMembers) => {
          this.members.set(res.data);
          this.totalMembers.set(res.total);
          this.addedLast30Days.set(res.addedLast30Days ?? 0);
          this.currentPage.set(res.page);
          this.pageSize.set(res.limit);
          this.totalPages.set(res.totalPages || 1);
          this.isLoading.set(false);
          this.isRosterLoading.set(false);
          // The roster is the truth about the count, so the header follows it after an add or a remove.
          this.group.update((group) => (group ? { ...group, memberCount: res.total } : group));
        },
        error: (error) => {
          this.isLoading.set(false);
          this.isRosterLoading.set(false);
          this.rosterError.set(this.groupService.extractErrorMessage(error, 'Failed to load the members.'));
        }
      });
  }

  onSearchChange(term: string): void {
    this.searchTerm.set(term);
    if (this.searchDebounceTimer) clearTimeout(this.searchDebounceTimer);
    this.searchDebounceTimer = setTimeout(() => {
      this.currentPage.set(1);
      this.loadMembers();
    }, 300);
  }

  clearSearch(): void {
    this.searchTerm.set('');
    this.currentPage.set(1);
    this.loadMembers();
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.currentPage()) return;
    this.currentPage.set(page);
    this.loadMembers();
  }

  changePageSize(size: number): void {
    this.pageSize.set(size);
    this.currentPage.set(1);
    this.loadMembers();
  }

  typeLabel(type: string): string {
    return this.typeOptions.find((option) => option.key === type)?.label ?? (type || '—');
  }

  // --- Add members -------------------------------------------------------

  openPicker(): void {
    if (!this.canPickUsers()) return;
    this.isPickerOpen.set(true);
    this.pickerError.set('');
    this.selectedUserIds.set(new Set());
    this.loadCandidates();
  }

  closePicker(): void {
    if (this.isAdding()) return;
    this.isPickerOpen.set(false);
  }

  onCandidateSearchChange(term: string): void {
    this.candidateSearch.set(term);
    if (this.candidateDebounceTimer) clearTimeout(this.candidateDebounceTimer);
    this.candidateDebounceTimer = setTimeout(() => this.loadCandidates(), 300);
  }

  /** Users of the group's school who are not members yet. */
  loadCandidates(): void {
    const group = this.group();
    if (!group) return;

    this.isCandidatesLoading.set(true);
    this.userService
      .getUsers({ schoolId: group.schoolId, search: this.candidateSearch(), page: 1, limit: 25 })
      .subscribe({
        next: (res) => {
          const members = new Set(this.members().map((member) => member.userId));
          this.candidates.set(res.data.filter((user) => !members.has(user.id)));
          this.isCandidatesLoading.set(false);
        },
        error: (error) => {
          this.pickerError.set(this.groupService.extractErrorMessage(error, 'Failed to load users.'));
          this.isCandidatesLoading.set(false);
        }
      });
  }

  isSelected(userId: string): boolean {
    return this.selectedUserIds().has(userId);
  }

  toggleUser(userId: string): void {
    this.selectedUserIds.update((selected) => {
      const next = new Set(selected);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  }

  addSelected(): void {
    const userIds = [...this.selectedUserIds()];
    if (userIds.length === 0 || this.isAdding()) return;

    this.isAdding.set(true);
    this.pickerError.set('');
    this.groupService.addMembers(this.groupId(), userIds).subscribe({
      next: (res) => {
        this.isAdding.set(false);
        this.isPickerOpen.set(false);
        this.selectedUserIds.set(new Set());
        const skipped = res.alreadyMembers.length > 0 ? ` ${res.alreadyMembers.length} already were members.` : '';
        this.toast.success('Members added', {
          description: `${res.added.length} added to ${this.group()?.name ?? 'the group'}.${skipped}`
        });
        this.loadMembers();
      },
      error: (error) => {
        this.isAdding.set(false);
        this.pickerError.set(this.groupService.extractErrorMessage(error, 'The members could not be added.'));
      }
    });
  }

  // --- Remove a member ---------------------------------------------------

  openRemoveModal(member: GroupMember): void {
    this.memberToRemove.set(member);
  }

  closeRemoveModal(): void {
    if (this.isRemoving()) return;
    this.memberToRemove.set(null);
  }

  confirmRemove(): void {
    const member = this.memberToRemove();
    if (!member || this.isRemoving()) return;

    this.isRemoving.set(true);
    this.groupService.removeMember(this.groupId(), member.userId).subscribe({
      next: () => {
        this.isRemoving.set(false);
        this.memberToRemove.set(null);
        this.toast.success('Member removed', {
          description: `${member.fullName} lost the access that came from this group.`
        });
        // Removing the last row of the last page would leave an empty page, so step back first.
        if (this.members().length === 1 && this.currentPage() > 1) {
          this.currentPage.update((page) => page - 1);
        }
        this.loadMembers();
      },
      error: (error) => {
        this.isRemoving.set(false);
        this.memberToRemove.set(null);
        const message = this.groupService.extractErrorMessage(error, 'The member could not be removed.');
        this.rosterError.set(message);
        this.toast.error('Remove failed', { description: message });
      }
    });
  }
}
