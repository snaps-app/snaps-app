import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, Github, Key, Settings as SettingsIcon, SlidersHorizontal, Users, Variable } from 'lucide-react';
import { disconnectGithub, getGithubConfig, upsertGithubConfig } from '@/services/projects';
import { useProjectRole } from '@/contexts/project-role-context';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Button } from '@/app/components/ui/button';
import { Spinner } from '@/app/components/ui/spinner';
import { ProjectSettingsGeneral } from '@/app/components/project/project-settings-general';
import { ProjectConfigEntriesPanel } from '@/app/components/project/project-config-entries-panel';
import { EditProjectGithubConfig } from '@/app/components/project/edit-project-github-config';
import { ProjectApiKeysPanel } from '@/app/components/project/project-api-keys-panel';
import { ProjectAdoPanel } from '@/app/components/project/project-ado';
import { ProjectWorkTypesPanel } from '@/app/components/project/project-work-types';
import { MembersView } from '@/app/components/views/members-view';

/**
 * Hub de Settings do projeto (B3).
 *
 * As quatro abas sao as que JA tem conteudo. Environments, Axon do Projeto,
 * Automacao e Limites e Rotinas de IA sao requisitos registrados do E22
 * (Sprint 30.0) e NAO aparecem aqui nem como aba vazia: aba que abre e nao tem
 * nada e a mesma familia do botao morto (C17/E19). O encaixe para elas e esta
 * estrutura de codigo, nao um rotulo visivel.
 */
export const SETTINGS_TABS = ['general', 'config', 'members', 'integrations', 'work-types', 'api-keys'] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

const TAB_LABEL: Record<SettingsTab, string> = {
    general: 'General',
    config: 'Config',
    members: 'Members',
    integrations: 'Integrations',
    'work-types': 'Work types',
    'api-keys': 'API Keys',
};

const TAB_ICON = {
    general: SlidersHorizontal,
    config: Variable,
    members: Users,
    integrations: Github,
    'work-types': SlidersHorizontal,
    'api-keys': Key,
} as const;

export function ProjectSettings() {
    const { projectId, tab } = useParams<{ projectId: string; tab?: string }>();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { can, loading: roleLoading } = useProjectRole();

    const canWrite = can('write');
    const canManage = can('manage_members');
    const canViewMembers = can('view_members');

    const abasVisiveis: SettingsTab[] = SETTINGS_TABS.filter(
        (t) => t !== 'members' || canViewMembers
    );

    const requested = tab ?? searchParams.get('tab');
    const selected = requested === 'github' ? 'integrations' : requested;
    const abaPedida = (SETTINGS_TABS as readonly string[]).includes(selected ?? '')
        ? (selected as SettingsTab)
        : 'general';
    // Uma aba que o papel nao alcanca nao vira tela em branco nem erro: cai na
    // Geral, que todo mundo com acesso ao projeto pode ler.
    const abaAtiva: SettingsTab = abasVisiveis.includes(abaPedida) ? abaPedida : 'general';

    const [projectName, setProjectName] = useState('');

    // Config do GitHub mora no hub, nao na aba.
    //
    // O Radix desmonta o painel inativo, entao estado guardado la dentro
    // sumiria a cada troca de aba -- e `repoNames` e lido tambem pela aba Geral,
    // que oferece os escopos do .env a partir dele. Uma so carga, no hub.
    const [repoOwner, setRepoOwner] = useState('');
    const [repoNames, setRepoNames] = useState('');
    const [githubPat, setGithubPat] = useState('');
    const [hasSavedConfig, setHasSavedConfig] = useState(false);
    const [savedGithubRepo, setSavedGithubRepo] = useState({ owner: '', names: '' });
    const [lastSyncAt, setLastSyncAt] = useState('');
    const [syncStatus, setSyncStatus] = useState('');
    const [githubError, setGithubError] = useState('');
    const [githubSavedAt, setGithubSavedAt] = useState('');
    const [isSavingGithub, setIsSavingGithub] = useState(false);

    useEffect(() => {
        if (!projectId) return;
        let ativo = true;
        const carregar = async () => {
            try {
                const config = await getGithubConfig(projectId);
                if (!ativo) return;
                setRepoOwner(config.repo_owner);
                setRepoNames(config.repo_names || '');
                setHasSavedConfig(true);
                setSavedGithubRepo({ owner: config.repo_owner, names: config.repo_names || '' });
                if (config.last_sync_at) setLastSyncAt(new Date(config.last_sync_at).toLocaleString());
                setSyncStatus(config.sync_status || '');
            } catch {
                // Projeto sem GitHub configurado e o caso normal, nao um erro.
                if (ativo) setHasSavedConfig(false);
            }
        };
        carregar();
        return () => { ativo = false; };
    }, [projectId]);

    const hasUnsavedConfigChanges =
        repoOwner !== savedGithubRepo.owner || repoNames !== savedGithubRepo.names;

    const handleSaveGithub = async () => {
        if (!projectId || isSavingGithub) return;
        setGithubError('');
        setGithubSavedAt('');
        if (!repoOwner || !repoNames || !githubPat) {
            setGithubError(
                'To save the GitHub settings, provide the repositories and the PAT. The stored token is never shown.'
            );
            return;
        }
        setIsSavingGithub(true);
        try {
            await upsertGithubConfig(projectId, {
                repo_owner: repoOwner,
                repo_names: repoNames,
                github_pat: githubPat,
            });
            setGithubPat('');
            setHasSavedConfig(true);
            setSavedGithubRepo({ owner: repoOwner, names: repoNames });
            setGithubSavedAt(new Date().toLocaleTimeString());
        } catch (error: any) {
            setGithubError(
                error?.response?.data?.detail ||
                'Could not save. Check your permissions and try again.'
            );
        } finally {
            setIsSavingGithub(false);
        }
    };

    if (!projectId) return null;

    if (roleLoading) {
        return (
            <div className="flex items-center justify-center py-24 min-h-[500px]">
                <Spinner size="lg" label="Loading permissions..." color="orange" />
            </div>
        );
    }

    return (
        <div className="p-6 max-w-5xl mx-auto">
            <motion.div initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mb-6">
                <button
                    onClick={() => navigate(`/project/${projectId}`)}
                    className="flex items-center gap-2 text-sm mb-4 transition-colors hover:text-white"
                    style={{ color: 'var(--snaps-text-secondary)' }}
                >
                    <ArrowLeft className="w-4 h-4" />
                    Back to project
                </button>

                <div className="flex items-center gap-3">
                    <div
                        className="p-2 rounded-xl"
                        style={{
                            background: 'rgba(168, 85, 247, 0.12)',
                            border: '1px solid rgba(168, 85, 247, 0.3)',
                        }}
                    >
                        <SettingsIcon className="w-6 h-6" style={{ color: 'var(--snaps-accent-purple)' }} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-white">Settings</h1>
                        <p className="text-sm" style={{ color: 'var(--snaps-text-secondary)' }}>
                            {projectName || 'Project configuration'}
                        </p>
                    </div>
                </div>
            </motion.div>

            <Tabs
                value={abaAtiva}
                onValueChange={(valor) => navigate(`/project/${projectId}/settings/${valor}`)}
            >
                <TabsList>
                    {abasVisiveis.map((t) => {
                        const Icon = TAB_ICON[t];
                        return (
                            <TabsTrigger key={t} value={t}>
                                <Icon className="w-4 h-4" />
                                {TAB_LABEL[t]}
                            </TabsTrigger>
                        );
                    })}
                </TabsList>

                <TabsContent value="general">
                    <ProjectSettingsGeneral
                        projectId={projectId}
                        canWrite={canWrite}
                        onProjectNameChange={setProjectName}
                    />
                </TabsContent>

                {/* Aba propria, e nao um bloco no fim da Geral: estas chaves
                    viram o `.env` do workspace de cada execucao, que nao e o
                    mesmo assunto que nome, descricao e template. Junto, o
                    "Save changes" da Geral aparecia embaixo de um painel que
                    salva sozinho e que ele nao salva — dois modelos de gravacao
                    na mesma tela, sem nada distinguindo um do outro.

                    O rotulo e `Config`, e nao `Environments`: esse nome e
                    requisito registrado do E22 (Sprint 30.0) e cobre mais coisa
                    do que o painel de hoje. */}
                <TabsContent value="config">
                    <ProjectConfigEntriesPanel projectId={projectId} repoNames={repoNames} />
                </TabsContent>

                {canViewMembers && (
                    <TabsContent value="members">
                        <MembersView embedded />
                    </TabsContent>
                )}

                <TabsContent value="integrations">
                    {!canWrite && (
                        <p
                            className="text-sm rounded-xl px-4 py-3 mb-4"
                            style={{
                                background: 'rgba(255,255,255,0.03)',
                                border: '1px solid rgba(255,255,255,0.08)',
                                color: 'var(--snaps-text-secondary)',
                            }}
                        >
                            Your role in this project is read-only. The integration is shown as configured and cannot be changed.
                        </p>
                    )}
                    <div className={canWrite ? undefined : 'pointer-events-none opacity-60'}>
                        <EditProjectGithubConfig
                            projectId={projectId}
                            readOnly={!canManage}
                            repoOwner={repoOwner}
                            setRepoOwner={setRepoOwner}
                            repoNames={repoNames}
                            setRepoNames={setRepoNames}
                            githubPat={githubPat}
                            setGithubPat={setGithubPat}
                            hasSavedConfig={hasSavedConfig}
                            hasUnsavedConfigChanges={hasUnsavedConfigChanges}
                            setHasSavedConfig={(saved) => {
                                setHasSavedConfig(saved);
                                if (saved) setSavedGithubRepo({ owner: repoOwner, names: repoNames });
                            }}
                            lastSyncAt={lastSyncAt}
                            syncStatus={syncStatus}
                            setSyncStatus={setSyncStatus}
                        />
                    </div>
                    {githubError && <p role="alert" className="text-sm text-red-400 mt-4">{githubError}</p>}
                    {githubSavedAt && !githubError && (
                        <p className="text-sm mt-4" style={{ color: 'var(--snaps-text-secondary)' }}>
                            Configuration saved at {githubSavedAt}.
                        </p>
                    )}
                    {canManage && (
                        // Botao proprio porque o "Update Project" da tela antiga
                        // salvava projeto e GitHub no mesmo clique. Separadas as
                        // abas, cada uma salva o que mostra.
                        <div className="pt-4 flex justify-end gap-2">
                            {hasSavedConfig && <Button variant="outline" disabled={isSavingGithub} onClick={async () => {
                                if (!window.confirm('Disconnect GitHub from this project?')) return;
                                setIsSavingGithub(true);
                                try {
                                    await disconnectGithub(projectId);
                                    setHasSavedConfig(false); setSavedGithubRepo({ owner: '', names: '' });
                                    setRepoOwner(''); setRepoNames(''); setGithubPat(''); setSyncStatus(''); setLastSyncAt('');
                                    setGithubError(''); setGithubSavedAt('');
                                } catch {
                                    setGithubError('Could not disconnect GitHub.');
                                } finally { setIsSavingGithub(false); }
                            }}>Disconnect GitHub</Button>}
                            <Button onClick={handleSaveGithub} disabled={isSavingGithub} size="lg" variant="cta">
                                {isSavingGithub ? 'Saving...' : 'Save GitHub settings'}
                            </Button>
                        </div>
                    )}
                    <ProjectAdoPanel projectId={projectId} canManage={canManage} />
                </TabsContent>

                <TabsContent value="work-types">
                    <ProjectWorkTypesPanel projectId={projectId} canManage={canManage} />
                </TabsContent>

                <TabsContent value="api-keys">
                    <ProjectApiKeysPanel projectId={projectId} />
                </TabsContent>
            </Tabs>
        </div>
    );
}
