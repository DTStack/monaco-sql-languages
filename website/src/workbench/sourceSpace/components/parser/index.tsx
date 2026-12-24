import { IMenuItemProps, IMoleculeContext, slots, UniqueId } from '@dtinsight/molecule';

import { Tree } from '@dtinsight/molecule/esm/client/components';

import './style.css';
import {
	addFile,
	initMolecule,
	openFile,
	openNewFile,
	updateExplorer
} from '@/services/fileManagerService';

export interface IFile {
	name: string;
	icon: string;
}

const { Explorer } = slots;

const Parser = ({ molecule }: { molecule: IMoleculeContext }) => {
	initMolecule(molecule);
	const handleAddFile = (item: IMenuItemProps) => {
		const newFile = addFile(item);
		const { language: curSQL } = newFile;
		const { explorerData } = updateExplorer(newFile) || {};

		molecule.explorer.update({
			id: curSQL,
			render: () => {
				return (
					explorerData && (
						<Tree data={explorerData?.[curSQL] as any} onSelect={openFile}></Tree>
					)
				);
			}
		});
		openNewFile(newFile);
	};

	const handleClick = (activeKeys: UniqueId[]) => {
		molecule.explorer.setActive(activeKeys);
	};

	return (
		<div className="folder-tree">
			<Explorer
				{...(molecule.explorer as any)}
				onToolbarClick={handleAddFile}
				onCollapseChange={handleClick}
			></Explorer>
		</div>
	);
};

export default Parser;
