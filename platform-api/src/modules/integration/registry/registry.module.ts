// Provider Registry (diretriz 2) — registro central + seed das definicoes.
import { Module } from '@nestjs/common';
import { ProviderRegistryService } from './provider-registry.service';
import { ProviderSeedService } from './provider-seed.service';
import { RegistryRepository } from './registry.repository';
import { IxcProvider } from './providers/ixc.provider';
import { UispProvider } from './providers/uisp.provider';
import { OpenAiProvider } from './providers/openai.provider';
import { AnthropicProvider } from './providers/anthropic.provider';
import { PostgresqlProvider } from './providers/postgresql.provider';
import { SqlServerProvider } from './providers/sqlserver.provider';
import { SmtpProvider } from './providers/smtp.provider';
import { S3Provider } from './providers/s3.provider';
import { WhatsappNivooProvider } from './providers/whatsapp-nivoo.provider';
import { WhatsappWahaProvider } from './providers/whatsapp-waha.provider';
import { GoogleWorkspaceProvider } from './providers/google-workspace.provider';
import { ConnectchatProvider } from './providers/connectchat.provider';
import { CodexCliService } from './providers/codex-cli.service';
import { CodexCliIntegrationProvider } from './providers/codex-cli.provider';

@Module({
  providers: [
    ProviderRegistryService,
    ProviderSeedService,
    RegistryRepository,
    IxcProvider,
    UispProvider,
    OpenAiProvider,
    AnthropicProvider,
    PostgresqlProvider,
    SqlServerProvider,
    SmtpProvider,
    S3Provider,
    WhatsappNivooProvider,
    WhatsappWahaProvider,
    GoogleWorkspaceProvider,
    ConnectchatProvider,
    CodexCliService,
    CodexCliIntegrationProvider,
  ],
  // GoogleWorkspaceProvider exportado: o OAuth controller monta a URL de
  // consentimento (buildConsentUrl) direto no provider.
  exports: [ProviderRegistryService, RegistryRepository, GoogleWorkspaceProvider, CodexCliService],
})
export class RegistryModule {}
